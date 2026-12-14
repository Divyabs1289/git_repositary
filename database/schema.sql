-- Food Order System - SQLite Database Schema

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'delivery')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  full_address TEXT NOT NULL,
  landmark TEXT DEFAULT '',
  city TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  is_default INTEGER DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS hotels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  description TEXT NOT NULL,
  rating REAL NOT NULL DEFAULT 4.5,
  delivery_time_mins INTEGER NOT NULL DEFAULT 30,
  price_for_two INTEGER NOT NULL DEFAULT 500,
  address TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  image_url TEXT NOT NULL,
  badge TEXT DEFAULT '',
  is_open INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hotel_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  price REAL NOT NULL,
  zomato_price REAL NOT NULL,
  swiggy_price REAL NOT NULL,
  eatsure_price REAL NOT NULL,
  is_veg INTEGER NOT NULL DEFAULT 1,
  is_bestseller INTEGER NOT NULL DEFAULT 0,
  prep_mins INTEGER NOT NULL DEFAULT 15,
  image_url TEXT NOT NULL,
  FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS delivery_partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER UNIQUE NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT 'Electric Scooter',
  vehicle_number TEXT NOT NULL,
  current_lat REAL NOT NULL,
  current_lng REAL NOT NULL,
  is_online INTEGER NOT NULL DEFAULT 1,
  avg_rating REAL NOT NULL DEFAULT 4.8,
  total_ratings INTEGER NOT NULL DEFAULT 12,
  total_deliveries INTEGER NOT NULL DEFAULT 48,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL,
  hotel_id INTEGER NOT NULL,
  delivery_partner_id INTEGER DEFAULT NULL,
  delivery_address TEXT NOT NULL,
  address_label TEXT NOT NULL,
  drop_lat REAL NOT NULL,
  drop_lng REAL NOT NULL,
  subtotal REAL NOT NULL,
  delivery_fee REAL NOT NULL,
  tax_amount REAL NOT NULL,
  payment_discount_pct REAL NOT NULL DEFAULT 0,
  payment_discount_amount REAL NOT NULL DEFAULT 0,
  discount_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL,
  savings_vs_zomato REAL NOT NULL DEFAULT 0,
  savings_vs_swiggy REAL NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  payment_details TEXT DEFAULT '',
  delivery_time_option TEXT NOT NULL,
  scheduled_slot TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED')),
  tracking_active INTEGER NOT NULL DEFAULT 1,
  delivery_lat REAL DEFAULT NULL,
  delivery_lng REAL DEFAULT NULL,
  progress_pct INTEGER NOT NULL DEFAULT 0,
  eta_mins INTEGER NOT NULL DEFAULT 28,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  accepted_at DATETIME DEFAULT NULL,
  delivered_at DATETIME DEFAULT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE,
  FOREIGN KEY (delivery_partner_id) REFERENCES delivery_partners(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  menu_item_id INTEGER NOT NULL,
  item_name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  total_price REAL NOT NULL,
  image_url TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS delivery_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER UNIQUE NOT NULL,
  user_id INTEGER NOT NULL,
  delivery_partner_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags TEXT DEFAULT '',
  comment TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (delivery_partner_id) REFERENCES delivery_partners(id) ON DELETE CASCADE
);
