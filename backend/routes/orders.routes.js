const express = require('express');
const { db } = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

const PAYMENT_DISCOUNT_RATES = {
  'UPI Payment (Google Pay, PhonePe, Paytm)': 10,
  'Credit Card': 8,
  'Debit Card': 5,
  'Net Banking': 7,
  'Cash on Delivery (COD)': 0
};

function getPaymentDiscountRate(method) {
  if (!method) return 0;
  if (Object.prototype.hasOwnProperty.call(PAYMENT_DISCOUNT_RATES, method)) {
    return PAYMENT_DISCOUNT_RATES[method];
  }
  const lower = method.toLowerCase();
  if (lower.includes('upi')) return 10;
  if (lower.includes('credit')) return 8;
  if (lower.includes('debit')) return 5;
  if (lower.includes('net banking')) return 7;
  return 0;
}

// POST /api/orders - Place a new order
router.post('/', authenticate, requireRole('customer'), (req, res) => {
  try {
    const {
      hotel_id,
      items,
      address_id,
      custom_address,
      payment_method,
      payment_details = '',
      delivery_time_option,
      scheduled_slot = '',
      promo_code = ''
    } = req.body;

    if (!hotel_id || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Hotel and at least one menu item are required.' });
    }
    if (!payment_method) {
      return res.status(400).json({ error: 'Please select a payment option.' });
    }
    if (!delivery_time_option) {
      return res.status(400).json({ error: 'Please select a delivery time option.' });
    }

    const hotel = db.prepare('SELECT * FROM hotels WHERE id = ?').get(Number(hotel_id));
    if (!hotel) {
      return res.status(404).json({ error: 'Selected hotel not found.' });
    }

    // Resolve delivery address
    let deliveryAddress = '';
    let addressLabel = 'Custom';
    let dropLat = 12.9765;
    let dropLng = 77.6380;

    if (address_id) {
      const addr = db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(Number(address_id), req.user.id);
      if (!addr) {
        return res.status(404).json({ error: 'Selected address not found.' });
      }
      deliveryAddress = `${addr.full_address}${addr.landmark ? ', ' + addr.landmark : ''}, ${addr.city}`;
      addressLabel = addr.label;
      dropLat = addr.lat;
      dropLng = addr.lng;
    } else if (custom_address && custom_address.full_address) {
      deliveryAddress = custom_address.full_address;
      addressLabel = custom_address.label || 'Delivery';
    } else {
      return res.status(400).json({ error: 'Please select or enter a delivery address.' });
    }

    // Fetch authoritative menu items from DB and calculate totals & platform savings
    const getMenuItem = db.prepare('SELECT * FROM menu_items WHERE id = ? AND hotel_id = ?');
    let subtotal = 0;
    let zomatoTotal = 0;
    let swiggyTotal = 0;
    const validatedItems = [];

    for (const reqItem of items) {
      const qty = Math.max(1, parseInt(reqItem.quantity, 10) || 1);
      const dbItem = getMenuItem.get(Number(reqItem.menu_item_id), hotel.id);
      if (!dbItem) {
        return res.status(400).json({ error: `Invalid menu item (${reqItem.menu_item_id}) for this hotel.` });
      }
      const lineTotal = dbItem.price * qty;
      subtotal += lineTotal;
      zomatoTotal += dbItem.zomato_price * qty;
      swiggyTotal += dbItem.swiggy_price * qty;

      validatedItems.push({
        menu_item_id: dbItem.id,
        item_name: dbItem.name,
        quantity: qty,
        unit_price: dbItem.price,
        total_price: lineTotal,
        image_url: dbItem.image_url
      });
    }

    // Delivery fee based on delivery time option
    let deliveryFee = subtotal >= 499 ? 0 : 29;
    let etaMins = hotel.delivery_time_mins;
    if (delivery_time_option === 'Express Priority (15-20 mins)') {
      deliveryFee = 49;
      etaMins = Math.max(15, hotel.delivery_time_mins - 10);
    } else if (delivery_time_option === 'Scheduled Delivery') {
      deliveryFee = 19;
      etaMins = 45;
    }

    const taxAmount = Number((subtotal * 0.05).toFixed(2));
    const grossBeforeDiscount = Number((subtotal + deliveryFee + taxAmount).toFixed(2));

    // Deterministic payment method discount (calculated once from gross total, never applied twice)
    const paymentDiscountPct = getPaymentDiscountRate(payment_method);
    const paymentDiscountAmount = Number((grossBeforeDiscount * (paymentDiscountPct / 100)).toFixed(2));

    let promoDiscount = 0;
    if (promo_code && promo_code.trim().toUpperCase() === 'FEAST50' && subtotal >= 250) {
      promoDiscount = 50;
    }

    const totalDiscountAmount = Number((paymentDiscountAmount + promoDiscount).toFixed(2));
    const totalAmount = Math.max(0, Number((grossBeforeDiscount - totalDiscountAmount).toFixed(2)));
    const savingsVsZomato = Math.max(0, Number((zomatoTotal - subtotal).toFixed(2)));
    const savingsVsSwiggy = Math.max(0, Number((swiggyTotal - subtotal).toFixed(2)));

    const orderCode = 'FE-' + Math.floor(100000 + Math.random() * 900000);

    const insertOrder = db.prepare(`
      INSERT INTO orders (
        order_code, user_id, hotel_id, delivery_address, address_label,
        drop_lat, drop_lng, subtotal, delivery_fee, tax_amount,
        payment_discount_pct, payment_discount_amount, discount_amount,
        total_amount, savings_vs_zomato, savings_vs_swiggy,
        payment_method, payment_details, delivery_time_option, scheduled_slot,
        status, tracking_active, eta_mins
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 1, ?)
    `);

    const orderResult = insertOrder.run(
      orderCode, req.user.id, hotel.id, deliveryAddress, addressLabel,
      dropLat, dropLng, subtotal, deliveryFee, taxAmount,
      paymentDiscountPct, paymentDiscountAmount, totalDiscountAmount,
      totalAmount, savingsVsZomato, savingsVsSwiggy,
      payment_method, String(payment_details || '').slice(0, 120), delivery_time_option, scheduled_slot, etaMins
    );

    const orderId = orderResult.lastInsertRowid;

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, total_price, image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const vi of validatedItems) {
      insertOrderItem.run(orderId, vi.menu_item_id, vi.item_name, vi.quantity, vi.unit_price, vi.total_price, vi.image_url);
    }

    const createdOrder = db.prepare(`
      SELECT o.*, h.name AS hotel_name, h.address AS hotel_address, h.lat AS hotel_lat, h.lng AS hotel_lng, h.image_url AS hotel_image
      FROM orders o
      JOIN hotels h ON h.id = o.hotel_id
      WHERE o.id = ?
    `).get(orderId);

    res.status(201).json({
      message: 'Order placed successfully!',
      order: {
        ...createdOrder,
        items: validatedItems
      }
    });
  } catch (err) {
    console.error('Place order error:', err);
    res.status(500).json({ error: 'Failed to place order.' });
  }
});

// GET /api/orders - Get all orders for current logged-in customer
router.get('/', authenticate, requireRole('customer'), (req, res) => {
  const orders = db.prepare(`
    SELECT o.*,
           h.name AS hotel_name,
           h.image_url AS hotel_image,
           h.address AS hotel_address,
           h.lat AS hotel_lat,
           h.lng AS hotel_lng,
           dp.vehicle_type,
           dp.vehicle_number,
           dp.avg_rating AS partner_rating,
           du.name AS partner_name,
           du.phone AS partner_phone,
           dr.rating AS user_given_rating,
           dr.tags AS user_rating_tags,
           dr.comment AS user_rating_comment
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    LEFT JOIN delivery_partners dp ON dp.id = o.delivery_partner_id
    LEFT JOIN users du ON du.id = dp.user_id
    LEFT JOIN delivery_ratings dr ON dr.order_id = o.id
    WHERE o.user_id = ?
    ORDER BY o.id DESC
  `).all(req.user.id);

  const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');

  const formatted = orders.map((o) => {
    const isTrackingVisible = o.tracking_active === 1 && o.status !== 'DELIVERED';
    return {
      ...o,
      tracking_active: isTrackingVisible,
      // Hide delivery partner live coordinates completely once delivered!
      delivery_lat: isTrackingVisible ? o.delivery_lat : null,
      delivery_lng: isTrackingVisible ? o.delivery_lng : null,
      items: getItems.all(o.id)
    };
  });

  res.json({ orders: formatted });
});

// GET /api/orders/:id/tracking - Live location tracking endpoint for an order
router.get('/:id/tracking', authenticate, (req, res) => {
  const orderId = Number(req.params.id);
  const order = db.prepare(`
    SELECT o.*,
           h.name AS hotel_name,
           h.address AS hotel_address,
           h.lat AS hotel_lat,
           h.lng AS hotel_lng,
           dp.vehicle_type,
           dp.vehicle_number,
           dp.avg_rating AS partner_rating,
           du.name AS partner_name,
           du.phone AS partner_phone,
           dr.rating AS user_given_rating
    FROM orders o
    JOIN hotels h ON h.id = o.hotel_id
    LEFT JOIN delivery_partners dp ON dp.id = o.delivery_partner_id
    LEFT JOIN users du ON du.id = dp.user_id
    LEFT JOIN delivery_ratings dr ON dr.order_id = o.id
    WHERE o.id = ?
  `).get(orderId);

  if (!order) {
    return res.status(404).json({ error: 'Order not found.' });
  }

  if (req.user.role === 'customer' && order.user_id !== req.user.id) {
    return res.status(403).json({ error: 'Unauthorized to view this order.' });
  }

  // Requirement: After complete the delivery disappear the location tracking of delivery boy
  if (order.status === 'DELIVERED' || order.tracking_active === 0) {
    return res.json({
      orderId: order.id,
      orderCode: order.order_code,
      status: 'DELIVERED',
      trackingActive: false,
      deliveryLocation: null,
      partner: order.partner_name
        ? {
            id: order.delivery_partner_id,
            name: order.partner_name,
            rating: order.partner_rating
          }
        : null,
      userGivenRating: order.user_given_rating || null,
      deliveredAt: order.delivered_at
    });
  }

  res.json({
    orderId: order.id,
    orderCode: order.order_code,
    status: order.status,
    trackingActive: true,
    progressPct: order.progress_pct,
    etaMins: order.eta_mins,
    hotel: {
      name: order.hotel_name,
      address: order.hotel_address,
      lat: order.hotel_lat,
      lng: order.hotel_lng
    },
    customerDrop: {
      label: order.address_label,
      address: order.delivery_address,
      lat: order.drop_lat,
      lng: order.drop_lng
    },
    deliveryLocation: order.delivery_lat != null
      ? { lat: order.delivery_lat, lng: order.delivery_lng }
      : null,
    partner: order.delivery_partner_id
      ? {
          id: order.delivery_partner_id,
          name: order.partner_name,
          phone: order.partner_phone,
          vehicleType: order.vehicle_type,
          vehicleNumber: order.vehicle_number,
          rating: order.partner_rating
        }
      : null
  });
});

// POST /api/orders/:id/rate - Submit rating for delivery partner after delivery completion
router.post('/:id/rate', authenticate, requireRole('customer'), (req, res) => {
  try {
    const orderId = Number(req.params.id);
    const { rating, tags = [], comment = '' } = req.body;

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, req.user.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.status !== 'DELIVERED') {
      return res.status(400).json({ error: 'You can rate the delivery partner once the order is delivered.' });
    }
    if (!order.delivery_partner_id) {
      return res.status(400).json({ error: 'No delivery partner assigned to this order.' });
    }

    const existing = db.prepare('SELECT id FROM delivery_ratings WHERE order_id = ?').get(orderId);
    if (existing) {
      return res.status(409).json({ error: 'You have already rated this delivery.' });
    }

    const tagsStr = Array.isArray(tags) ? tags.join(', ') : String(tags || '');

    db.prepare(`
      INSERT INTO delivery_ratings (order_id, user_id, delivery_partner_id, rating, tags, comment)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(orderId, req.user.id, order.delivery_partner_id, numericRating, tagsStr, comment.trim());

    // Update delivery partner aggregate rating
    const partner = db.prepare('SELECT avg_rating, total_ratings FROM delivery_partners WHERE id = ?').get(order.delivery_partner_id);
    const newTotal = partner.total_ratings + 1;
    const newAvg = Number((((partner.avg_rating * partner.total_ratings) + numericRating) / newTotal).toFixed(2));

    db.prepare('UPDATE delivery_partners SET avg_rating = ?, total_ratings = ? WHERE id = ?')
      .run(newAvg, newTotal, order.delivery_partner_id);

    res.status(201).json({
      message: 'Thank you for rating your delivery partner!',
      rating: numericRating,
      partnerAvgRating: newAvg
    });
  } catch (err) {
    console.error('Rate delivery error:', err);
    res.status(500).json({ error: 'Failed to submit rating.' });
  }
});

module.exports = router;
