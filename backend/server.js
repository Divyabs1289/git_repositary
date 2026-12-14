const path = require('path');
const express = require('express');
const cors = require('cors');
const { initializeDatabase } = require('./config/initDb');

const authRoutes = require('./routes/auth.routes');
const hotelsRoutes = require('./routes/hotels.routes');
const ordersRoutes = require('./routes/orders.routes');
const deliveryRoutes = require('./routes/delivery.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize & seed SQLite database
initializeDatabase();

app.use(cors());
app.use(express.json());

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/hotels', hotelsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/delivery', deliveryRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'FoodExpress Food Order System', timestamp: new Date().toISOString() });
});

// Serve static frontend files
const frontendDir = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendDir));

// Fallback for customer and delivery pages
app.get('/delivery', (req, res) => {
  res.sendFile(path.join(frontendDir, 'delivery.html'));
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n====================================================`);
  console.log(`  FoodExpress - Full-Stack Food Order System`);
  console.log(`  Customer App:       http://localhost:${PORT}`);
  console.log(`  Delivery Dashboard: http://localhost:${PORT}/delivery.html`);
  console.log(`  SQLite Database:    database/food_order.db`);
  console.log(`====================================================\n`);
});
