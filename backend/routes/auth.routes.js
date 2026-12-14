const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { db } = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

function createSession(userId, role) {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, role) VALUES (?, ?, ?)').run(token, userId, role);
  return token;
}

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const { name, email, phone, password, role = 'customer', vehicle_type, vehicle_number } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({ error: 'Name, email, phone, and password are required.' });
    }
    if (!['customer', 'delivery'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db.prepare(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    ).run(name.trim(), email.toLowerCase().trim(), phone.trim(), passwordHash, role);

    const userId = result.lastInsertRowid;

    if (role === 'customer') {
      db.prepare(
        'INSERT INTO addresses (user_id, label, full_address, landmark, city, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(userId, 'Home', '14th Main, Indiranagar', 'Near Central Park', 'Bengaluru', 12.9765, 77.6395, 1);
    } else {
      db.prepare(
        'INSERT INTO delivery_partners (user_id, vehicle_type, vehicle_number, current_lat, current_lng, is_online) VALUES (?, ?, ?, ?, ?, 1)'
      ).run(userId, vehicle_type || 'Electric Scooter', vehicle_number || 'KA-01-EV-1020', 12.9710, 77.6150);
    }

    const token = createSession(userId, role);
    const user = db.prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?').get(userId);

    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Failed to register account.' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password, role } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (role && user.role !== role) {
      return res.status(403).json({
        error: `This account is registered as a ${user.role}. Please use the ${user.role} login portal.`
      });
    }

    const token = createSession(user.id, user.role);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.user.token);
  res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const addresses = req.user.role === 'customer'
    ? db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC').all(req.user.id)
    : [];
  const deliveryProfile = req.user.role === 'delivery'
    ? db.prepare('SELECT * FROM delivery_partners WHERE user_id = ?').get(req.user.id)
    : null;

  res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role
    },
    addresses,
    deliveryProfile
  });
});

// GET /api/auth/addresses
router.get('/addresses', authenticate, (req, res) => {
  const addresses = db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC').all(req.user.id);
  res.json({ addresses });
});

// POST /api/auth/addresses
router.post('/addresses', authenticate, (req, res) => {
  const { label, full_address, landmark = '', city = 'Bengaluru', lat, lng, is_default = false } = req.body;
  if (!label || !full_address) {
    return res.status(400).json({ error: 'Address label and full address are required.' });
  }

  // Generate realistic city coords around central Bengaluru if not provided
  const finalLat = typeof lat === 'number' ? lat : Number((12.93 + Math.random() * 0.06).toFixed(4));
  const finalLng = typeof lng === 'number' ? lng : Number((77.59 + Math.random() * 0.06).toFixed(4));

  if (is_default) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
  }

  const result = db.prepare(
    'INSERT INTO addresses (user_id, label, full_address, landmark, city, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, label.trim(), full_address.trim(), landmark.trim(), city.trim(), finalLat, finalLng, is_default ? 1 : 0);

  const address = db.prepare('SELECT * FROM addresses WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ address });
});

module.exports = router;
