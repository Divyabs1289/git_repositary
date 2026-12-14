const express = require('express');
const { db } = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { haversineDistanceKm } = require('../utils/geo');

const router = express.Router();

function getPartnerByUserId(userId) {
  return db.prepare(`
    SELECT dp.*, u.name, u.email, u.phone
    FROM delivery_partners dp
    JOIN users u ON u.id = dp.user_id
    WHERE dp.user_id = ?
  `).get(userId);
}

// GET /api/delivery/dashboard - Partner profile, active assignment, recent completed orders
router.get('/dashboard', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) {
    return res.status(404).json({ error: 'Delivery partner profile not found.' });
  }

  const activeOrder = db.prepare(`
    SELECT o.*,
           h.name AS hotel_name, h.address AS hotel_address, h.lat AS hotel_lat, h.lng AS hotel_lng,
           cu.name AS customer_name, cu.phone AS customer_phone
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    JOIN users cu ON cu.id = o.user_id
    WHERE o.delivery_partner_id = ? AND o.status != 'DELIVERED'
    ORDER BY o.id DESC
    LIMIT 1
  `).get(partner.id);

  let activeOrderItems = [];
  if (activeOrder) {
    activeOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(activeOrder.id);
  }

  const completedOrders = db.prepare(`
    SELECT o.id, o.order_code, o.total_amount, o.delivery_fee, o.delivery_address, o.delivered_at,
           h.name AS hotel_name, dr.rating AS customer_rating, dr.tags AS rating_tags, dr.comment AS rating_comment
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    LEFT JOIN delivery_ratings dr ON dr.order_id = o.id
    WHERE o.delivery_partner_id = ? AND o.status = 'DELIVERED'
    ORDER BY o.delivered_at DESC
    LIMIT 10
  `).all(partner.id);

  res.json({
    partner: {
      ...partner,
      is_online: Boolean(partner.is_online)
    },
    activeOrder: activeOrder ? { ...activeOrder, items: activeOrderItems } : null,
    completedOrders
  });
});

// PATCH /api/delivery/status - Toggle online/offline or update partner GPS location
router.patch('/status', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Partner not found.' });

  const { is_online, lat, lng } = req.body;
  const nextOnline = typeof is_online === 'boolean' ? (is_online ? 1 : 0) : partner.is_online;
  const nextLat = typeof lat === 'number' ? lat : partner.current_lat;
  const nextLng = typeof lng === 'number' ? lng : partner.current_lng;

  db.prepare('UPDATE delivery_partners SET is_online = ?, current_lat = ?, current_lng = ? WHERE id = ?')
    .run(nextOnline, nextLat, nextLng, partner.id);

  res.json({
    is_online: Boolean(nextOnline),
    current_lat: nextLat,
    current_lng: nextLng
  });
});

// GET /api/delivery/available-orders - Pending orders sorted by nearest distance to delivery boy
router.get('/available-orders', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Partner not found.' });

  const pendingOrders = db.prepare(`
    SELECT o.*,
           h.name AS hotel_name, h.address AS hotel_address, h.lat AS hotel_lat, h.lng AS hotel_lng, h.image_url AS hotel_image,
           cu.name AS customer_name, cu.phone AS customer_phone
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    JOIN users cu ON cu.id = o.user_id
    WHERE o.status = 'PENDING' AND o.delivery_partner_id IS NULL
    ORDER BY o.created_at ASC
  `).all();

  const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');

  const withDistances = pendingOrders.map((order) => {
    const pickupDistanceKm = haversineDistanceKm(
      partner.current_lat,
      partner.current_lng,
      order.hotel_lat,
      order.hotel_lng
    );
    const routeDistanceKm = haversineDistanceKm(
      order.hotel_lat,
      order.hotel_lng,
      order.drop_lat,
      order.drop_lng
    );
    const totalTripKm = Number((pickupDistanceKm + routeDistanceKm).toFixed(2));
    const partnerPayout = Math.max(35, Math.round(25 + totalTripKm * 8));

    return {
      ...order,
      items: getItems.all(order.id),
      pickup_distance_km: pickupDistanceKm,
      route_distance_km: routeDistanceKm,
      total_trip_km: totalTripKm,
      partner_payout: partnerPayout,
      is_nearest: false
    };
  });

  withDistances.sort((a, b) => a.pickup_distance_km - b.pickup_distance_km);
  if (withDistances.length > 0) {
    withDistances[0].is_nearest = true;
  }

  res.json({
    partnerLocation: { lat: partner.current_lat, lng: partner.current_lng },
    orders: withDistances
  });
});

function assignOrderToPartner(orderId, partner) {
  const existingActive = db.prepare(
    "SELECT id FROM orders WHERE delivery_partner_id = ? AND status != 'DELIVERED'"
  ).get(partner.id);
  if (existingActive) {
    return { error: 'You already have an active delivery. Complete it before accepting another order.', status: 409 };
  }

  const result = db.prepare(`
    UPDATE orders
    SET delivery_partner_id = ?,
        status = 'ACCEPTED',
        tracking_active = 1,
        delivery_lat = ?,
        delivery_lng = ?,
        progress_pct = 15,
        accepted_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'PENDING' AND delivery_partner_id IS NULL
  `).run(partner.id, partner.current_lat, partner.current_lng, orderId);

  if (result.changes === 0) {
    return { error: 'Order is no longer available.', status: 409 };
  }

  const order = db.prepare(`
    SELECT o.*,
           h.name AS hotel_name, h.address AS hotel_address, h.lat AS hotel_lat, h.lng AS hotel_lng,
           cu.name AS customer_name, cu.phone AS customer_phone
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    JOIN users cu ON cu.id = o.user_id
    WHERE o.id = ?
  `).get(orderId);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

  return { order: { ...order, items } };
}

// POST /api/delivery/orders/accept-nearest - One-click accept nearest available order
router.post('/orders/accept-nearest', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Partner not found.' });
  if (!partner.is_online) {
    return res.status(400).json({ error: 'Go online first to accept orders.' });
  }

  const pendingOrders = db.prepare(`
    SELECT o.id, h.lat AS hotel_lat, h.lng AS hotel_lng
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    WHERE o.status = 'PENDING' AND o.delivery_partner_id IS NULL
  `).all();

  if (pendingOrders.length === 0) {
    return res.status(404).json({ error: 'No pending orders available nearby right now.' });
  }

  let nearest = pendingOrders[0];
  let minDist = haversineDistanceKm(partner.current_lat, partner.current_lng, nearest.hotel_lat, nearest.hotel_lng);

  for (let i = 1; i < pendingOrders.length; i++) {
    const d = haversineDistanceKm(partner.current_lat, partner.current_lng, pendingOrders[i].hotel_lat, pendingOrders[i].hotel_lng);
    if (d < minDist) {
      minDist = d;
      nearest = pendingOrders[i];
    }
  }

  const outcome = assignOrderToPartner(nearest.id, partner);
  if (outcome.error) {
    return res.status(outcome.status).json({ error: outcome.error });
  }

  res.json({
    message: `Accepted nearest order (${minDist} km away)!`,
    distanceKm: minDist,
    order: outcome.order
  });
});

// POST /api/delivery/orders/:id/accept - Accept specific order
router.post('/orders/:id/accept', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Partner not found.' });
  if (!partner.is_online) {
    return res.status(400).json({ error: 'Go online first to accept orders.' });
  }

  const outcome = assignOrderToPartner(Number(req.params.id), partner);
  if (outcome.error) {
    return res.status(outcome.status).json({ error: outcome.error });
  }

  res.json({ message: 'Order accepted!', order: outcome.order });
});

// PATCH /api/delivery/orders/:id/progress - Update live GPS location & delivery status
router.patch('/orders/:id/progress', authenticate, requireRole('delivery'), (req, res) => {
  const partner = getPartnerByUserId(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Partner not found.' });

  const orderId = Number(req.params.id);
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND delivery_partner_id = ?').get(orderId, partner.id);
  if (!order) {
    return res.status(404).json({ error: 'Assigned order not found.' });
  }

  const { status, lat, lng, progress_pct, eta_mins } = req.body;
  const allowedStatuses = ['ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED'];
  const nextStatus = status && allowedStatuses.includes(status) ? status : order.status;

  if (nextStatus === 'DELIVERED') {
    // Disappear delivery boy live location tracking immediately upon completion
    db.prepare(`
      UPDATE orders
      SET status = 'DELIVERED',
          tracking_active = 0,
          delivery_lat = NULL,
          delivery_lng = NULL,
          progress_pct = 100,
          eta_mins = 0,
          delivered_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(orderId);

    db.prepare(`
      UPDATE delivery_partners
      SET total_deliveries = total_deliveries + 1,
          current_lat = ?,
          current_lng = ?
      WHERE id = ?
    `).run(order.drop_lat, order.drop_lng, partner.id);

    const completed = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    return res.json({
      message: 'Delivery completed! Live location tracking is now closed.',
      trackingActive: false,
      order: completed
    });
  }

  const nextLat = typeof lat === 'number' ? lat : (order.delivery_lat ?? partner.current_lat);
  const nextLng = typeof lng === 'number' ? lng : (order.delivery_lng ?? partner.current_lng);
  const nextProgress = typeof progress_pct === 'number'
    ? Math.max(0, Math.min(99, Math.round(progress_pct)))
    : order.progress_pct;
  const nextEta = typeof eta_mins === 'number' ? Math.max(1, Math.round(eta_mins)) : order.eta_mins;

  db.prepare(`
    UPDATE orders
    SET status = ?,
        delivery_lat = ?,
        delivery_lng = ?,
        progress_pct = ?,
        eta_mins = ?,
        tracking_active = 1
    WHERE id = ?
  `).run(nextStatus, nextLat, nextLng, nextProgress, nextEta, orderId);

  db.prepare('UPDATE delivery_partners SET current_lat = ?, current_lng = ? WHERE id = ?')
    .run(nextLat, nextLng, partner.id);

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  res.json({
    message: 'Location and status updated.',
    trackingActive: true,
    order: updated
  });
});

module.exports = router;
