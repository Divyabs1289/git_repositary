const { db } = require('../config/db');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  const session = db.prepare(`
    SELECT s.token, s.user_id, s.role, u.name, u.email, u.phone
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);

  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }

  req.user = {
    id: session.user_id,
    role: session.role,
    name: session.name,
    email: session.email,
    phone: session.phone,
    token: session.token
  };

  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: `Access restricted to ${role} accounts.` });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
