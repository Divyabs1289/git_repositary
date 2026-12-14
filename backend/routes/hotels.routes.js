const express = require('express');
const { db } = require('../config/db');

const router = express.Router();

// GET /api/hotels - List all hotels with optional search and cuisine filter
router.get('/', (req, res) => {
  const { search = '', cuisine = '' } = req.query;
  let query = 'SELECT * FROM hotels WHERE is_open = 1';
  const params = [];

  if (search.trim()) {
    query += ' AND (LOWER(name) LIKE ? OR LOWER(cuisine) LIKE ? OR LOWER(description) LIKE ?)';
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term, term);
  }

  if (cuisine.trim() && cuisine.trim().toLowerCase() !== 'all') {
    query += ' AND LOWER(cuisine) LIKE ?';
    params.push(`%${cuisine.trim().toLowerCase()}%`);
  }

  query += ' ORDER BY rating DESC, id ASC';
  const hotels = db.prepare(query).all(...params);
  res.json({ hotels });
});

// GET /api/hotels/:id - Get hotel details and its specific menu with competitor price comparisons
router.get('/:id', (req, res) => {
  const hotelId = Number(req.params.id);
  const hotel = db.prepare('SELECT * FROM hotels WHERE id = ?').get(hotelId);
  if (!hotel) {
    return res.status(404).json({ error: 'Hotel not found.' });
  }

  const menu = db.prepare('SELECT * FROM menu_items WHERE hotel_id = ? ORDER BY is_bestseller DESC, category ASC, id ASC').all(hotelId);

  const enrichedMenu = menu.map((item) => ({
    ...item,
    is_veg: Boolean(item.is_veg),
    is_bestseller: Boolean(item.is_bestseller),
    comparisons: [
      { platform: 'FoodExpress (Us)', price: item.price, is_cheapest: true, savings: 0 },
      { platform: 'Zomato', price: item.zomato_price, is_cheapest: false, savings: Math.max(0, item.zomato_price - item.price) },
      { platform: 'Swiggy', price: item.swiggy_price, is_cheapest: false, savings: Math.max(0, item.swiggy_price - item.price) },
      { platform: 'EatSure', price: item.eatsure_price, is_cheapest: false, savings: Math.max(0, item.eatsure_price - item.price) }
    ]
  }));

  res.json({ hotel, menu: enrichedMenu });
});

module.exports = router;
