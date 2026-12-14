const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { db } = require('./db');

function initializeDatabase() {
  const schemaPath = path.join(__dirname, '..', '..', 'database', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  // Check if already seeded
  const existingHotels = db.prepare('SELECT COUNT(*) AS count FROM hotels').get();
  if (existingHotels.count > 0) {
    return;
  }

  console.log('Seeding Food Order System SQLite database...');

  const passwordHash = bcrypt.hashSync('password123', 10);

  // 1. Seed Users (2 customers, 2 delivery partners)
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
  );

  const cust1 = insertUser.run('Aarav Sharma', 'aarav@example.com', '+91 98765 43210', passwordHash, 'customer');
  const cust2 = insertUser.run('Priya Patel', 'priya@example.com', '+91 98220 11223', passwordHash, 'customer');
  const del1 = insertUser.run('Rohan Verma', 'rohan.delivery@example.com', '+91 99110 22334', passwordHash, 'delivery');
  const del2 = insertUser.run('Arjun Nair', 'arjun.delivery@example.com', '+91 99220 33445', passwordHash, 'delivery');

  // 2. Seed Addresses for customers
  const insertAddress = db.prepare(
    'INSERT INTO addresses (user_id, label, full_address, landmark, city, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertAddress.run(cust1.lastInsertRowid, 'Home', 'Flat 402, Emerald Residency, 12th Main Rd, Indiranagar', 'Near Metro Station', 'Bengaluru', 12.9784, 77.6408, 1);
  insertAddress.run(cust1.lastInsertRowid, 'Work', '5th Floor, TechPark Tower B, Outer Ring Road', 'Opposite Bellandur Gate', 'Bengaluru', 12.9352, 77.6762, 0);
  insertAddress.run(cust2.lastInsertRowid, 'Home', '21B, Maple Heights, Koramangala 4th Block', 'Next to Sony Signal', 'Bengaluru', 12.9355, 77.6245, 1);

  // 3. Seed Delivery Partners
  const insertPartner = db.prepare(
    'INSERT INTO delivery_partners (user_id, vehicle_type, vehicle_number, current_lat, current_lng, is_online, avg_rating, total_ratings, total_deliveries) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertPartner.run(del1.lastInsertRowid, 'Electric Scooter', 'KA-01-EV-4821', 12.9735, 77.6195, 1, 4.9, 28, 142);
  insertPartner.run(del2.lastInsertRowid, 'Motorbike', 'KA-05-MB-9014', 12.9520, 77.6380, 1, 4.7, 19, 96);

  // 4. Seed Hotels
  const hotelsData = [
    {
      name: 'Spice Garden Royal',
      cuisine: 'North Indian • Mughlai • Kebabs',
      description: 'Slow-simmered royal curries, charcoal tandoori kebabs, and artisanal breads crafted by master chefs.',
      rating: 4.8,
      delivery_time_mins: 28,
      price_for_two: 550,
      address: '100 Feet Road, Indiranagar, Bengaluru',
      lat: 12.9719,
      lng: 77.6412,
      image_url: 'assets/images/hotel-spice.svg',
      badge: 'Top Rated'
    },
    {
      name: 'The Urban Burger Co.',
      cuisine: 'Gourmet Burgers • American • Shakes',
      description: 'Juicy smashed patties, brioche buns toasted in herb butter, and crispy truffle-seasoned fries.',
      rating: 4.7,
      delivery_time_mins: 22,
      price_for_two: 480,
      address: 'Church Street, MG Road, Bengaluru',
      lat: 12.9750,
      lng: 77.6045,
      image_url: 'assets/images/hotel-burger.svg',
      badge: 'Fastest'
    },
    {
      name: 'Bella Napoli Pizzeria',
      cuisine: 'Wood-Fired Pizza • Italian • Pasta',
      description: 'Authentic 48-hour fermented Neapolitan sourdough pizzas baked in a 450°C stone oven.',
      rating: 4.9,
      delivery_time_mins: 30,
      price_for_two: 650,
      address: '80 Feet Road, Koramangala, Bengaluru',
      lat: 12.9362,
      lng: 77.6285,
      image_url: 'assets/images/hotel-pizza.svg',
      badge: 'Chef Choice'
    },
    {
      name: 'Biryani House Express',
      cuisine: 'Hyderabadi • Dum Biryani • Desserts',
      description: 'Aromatic saffron-infused basmati rice sealed in clay handis with tender marinated spices.',
      rating: 4.6,
      delivery_time_mins: 25,
      price_for_two: 520,
      address: 'Residency Road, Ashok Nagar, Bengaluru',
      lat: 12.9685,
      lng: 77.6012,
      image_url: 'assets/images/hotel-biryani.svg',
      badge: 'Best Value'
    },
    {
      name: 'Sakura Sushi & Bowls',
      cuisine: 'Japanese • Sushi • Ramen',
      description: 'Hand-rolled maki sushi, rich slow-boiled tonkotsu ramen, and comforting glazed rice bowls.',
      rating: 4.8,
      delivery_time_mins: 32,
      price_for_two: 750,
      address: 'Lavelle Road, Shanthala Nagar, Bengaluru',
      lat: 12.9710,
      lng: 77.5970,
      image_url: 'assets/images/hotel-sushi.svg',
      badge: 'Gourmet'
    },
    {
      name: 'Green Bowl Café',
      cuisine: 'Healthy Bowls • Salads • Smoothies',
      description: 'Farm-fresh organic greens, superfood grain bowls, cold-pressed juices, and protein smoothies.',
      rating: 4.7,
      delivery_time_mins: 20,
      price_for_two: 440,
      address: 'HSR Layout Sector 2, Bengaluru',
      lat: 12.9141,
      lng: 77.6387,
      image_url: 'assets/images/hotel-salad.svg',
      badge: 'Healthy Pick'
    }
  ];

  const insertHotel = db.prepare(`
    INSERT INTO hotels (name, cuisine, description, rating, delivery_time_mins, price_for_two, address, lat, lng, image_url, badge)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const hotelIds = hotelsData.map((h) =>
    insertHotel.run(h.name, h.cuisine, h.description, h.rating, h.delivery_time_mins, h.price_for_two, h.address, h.lat, h.lng, h.image_url, h.badge).lastInsertRowid
  );

  // 5. Seed Menu Items per Hotel (with Zomato, Swiggy, EatSure comparison prices)
  const menuItemsData = [
    // Hotel 1: Spice Garden Royal
    [hotelIds[0], 'Royal Butter Chicken', 'Main Course', 'Tender tandoori chicken simmered in velvety tomato-cashew makhani gravy.', 299, 359, 349, 335, 0, 1, 18, 'assets/images/food-curry.svg'],
    [hotelIds[0], 'Paneer Tikka Masala', 'Main Course', 'Char-grilled cottage cheese cubes tossed in spiced onion-tomato masala.', 249, 299, 289, 279, 1, 1, 15, 'assets/images/food-paneer.svg'],
    [hotelIds[0], 'Garlic Butter Naan (2 Pcs)', 'Breads', 'Fluffy tandoor-baked flatbread brushed with roasted garlic & cultured butter.', 89, 115, 109, 105, 1, 0, 8, 'assets/images/food-naan.svg'],
    [hotelIds[0], 'Kashmiri Dum Aloo', 'Main Course', 'Baby potatoes slow-cooked in aromatic fennel and yogurt Kashmiri gravy.', 229, 275, 269, 259, 1, 0, 14, 'assets/images/food-curry.svg'],
    [hotelIds[0], 'Mango Lassi Royale', 'Beverages', 'Thick churned yogurt blended with Alphonso mango pulp and pistachios.', 119, 149, 145, 139, 1, 1, 5, 'assets/images/food-drink.svg'],

    // Hotel 2: The Urban Burger Co.
    [hotelIds[1], 'Double Smash Truffle Burger', 'Burgers', 'Two seared patties, aged cheddar, caramelized onions, and black truffle mayo.', 269, 329, 319, 309, 0, 1, 12, 'assets/images/food-burger.svg'],
    [hotelIds[1], 'Crispy Peri-Peri Chicken Burger', 'Burgers', 'Buttermilk fried chicken fillet glazed with smoky peri-peri sauce and slaw.', 239, 289, 279, 269, 0, 1, 12, 'assets/images/food-burger.svg'],
    [hotelIds[1], 'Classic Cheesy Veg Melt', 'Burgers', 'Crispy herb-potato patty stuffed with molten mozzarella and pickled jalapenos.', 189, 229, 219, 215, 1, 0, 10, 'assets/images/food-burger.svg'],
    [hotelIds[1], 'Loaded Parmesan Fries', 'Sides', 'Golden skin-on fries drizzled with garlic aioli, parmesan dust & herbs.', 149, 185, 179, 169, 1, 1, 8, 'assets/images/food-fries.svg'],
    [hotelIds[1], 'Belgian Chocolate Shake', 'Beverages', 'Rich 70% dark Belgian chocolate spun with vanilla bean ice cream.', 159, 199, 189, 185, 1, 0, 5, 'assets/images/food-drink.svg'],

    // Hotel 3: Bella Napoli Pizzeria
    [hotelIds[2], 'Wood-Fired Margherita Pizza', 'Pizzas', 'San Marzano tomatoes, fresh buffalo mozzarella, and sweet basil on sourdough.', 299, 369, 359, 349, 1, 1, 15, 'assets/images/food-pizza.svg'],
    [hotelIds[2], 'Pepperoni & Hot Honey Pizza', 'Pizzas', 'Crispy smoked pepperoni cups finished with chili-infused wildflower honey.', 389, 459, 449, 429, 0, 1, 16, 'assets/images/food-pizza.svg'],
    [hotelIds[2], 'Creamy Alfredo Penne Pasta', 'Pasta', 'Al dente penne tossed in roasted garlic parmesan cream and sweet corn.', 269, 319, 309, 299, 1, 0, 14, 'assets/images/food-pasta.svg'],
    [hotelIds[2], 'Cheesy Garlic Breadsticks', 'Sides', 'Warm herb-buttered dough sticks baked with mozzarella and marinara dip.', 139, 175, 169, 159, 1, 0, 10, 'assets/images/food-naan.svg'],
    [hotelIds[2], 'Classic Tiramisu Cup', 'Desserts', 'Espresso-soaked savoiardi layered with whipped mascarpone and cocoa.', 179, 225, 215, 205, 1, 1, 5, 'assets/images/food-dessert.svg'],

    // Hotel 4: Biryani House Express
    [hotelIds[3], 'Hyderabadi Chicken Dum Biryani', 'Biryani', 'Long-grain basmati rice dum-cooked with spiced chicken, saffron, and mint.', 279, 339, 329, 319, 0, 1, 18, 'assets/images/food-biryani.svg'],
    [hotelIds[3], 'Subz Zafrani Veg Biryani', 'Biryani', 'Garden vegetables, paneer, and caramelized onions layered with fragrant rice.', 229, 279, 269, 259, 1, 0, 15, 'assets/images/food-biryani.svg'],
    [hotelIds[3], 'Mutton Rogan Josh Biryani', 'Biryani', 'Slow-braised tender lamb pieces sealed in spiced royal basmati dum.', 369, 439, 429, 415, 0, 1, 20, 'assets/images/food-biryani.svg'],
    [hotelIds[3], 'Crispy Chicken 65', 'Starters', 'Fiery South-Indian spiced crispy chicken tossed with curry leaves.', 219, 269, 259, 249, 0, 1, 12, 'assets/images/food-curry.svg'],
    [hotelIds[3], 'Shahi Double Ka Meetha', 'Desserts', 'Saffron cardamom bread pudding topped with rabri and toasted almonds.', 109, 139, 135, 129, 1, 0, 6, 'assets/images/food-dessert.svg'],

    // Hotel 5: Sakura Sushi & Bowls
    [hotelIds[4], 'Salmon Avocado Sushi Roll (8 Pcs)', 'Sushi', 'Fresh Atlantic salmon, creamy avocado, and tobiko wrapped in nori & rice.', 399, 479, 469, 449, 0, 1, 15, 'assets/images/food-sushi.svg'],
    [hotelIds[4], 'Crispy Veg Tempura Roll', 'Sushi', 'Crunchy asparagus & sweet potato tempura rolled with spicy sesame mayo.', 289, 349, 339, 329, 1, 1, 14, 'assets/images/food-sushi.svg'],
    [hotelIds[4], 'Spicy Tonkotsu Ramen Bowl', 'Ramen', 'Rich 12-hour broth with springy noodles, soft-boiled egg, nori, and chili oil.', 349, 419, 409, 395, 0, 1, 16, 'assets/images/food-ramen.svg'],
    [hotelIds[4], 'Teriyaki Tofu Rice Bowl', 'Bowls', 'Glazed crispy tofu over steamed jasmine rice with edamame and sesame.', 259, 309, 299, 289, 1, 0, 12, 'assets/images/food-salad.svg'],
    [hotelIds[4], 'Matcha Mochi Dessert (3 Pcs)', 'Desserts', 'Pillowy Japanese rice cakes dusted with ceremonial Kyoto matcha.', 149, 189, 179, 169, 1, 0, 5, 'assets/images/food-dessert.svg'],

    // Hotel 6: Green Bowl Café
    [hotelIds[5], 'Mediterranean Quinoa Power Bowl', 'Salads & Bowls', 'Tri-color quinoa, roasted chickpeas, feta, olives, and lemon herb dressing.', 249, 299, 289, 279, 1, 1, 10, 'assets/images/food-salad.svg'],
    [hotelIds[5], 'Grilled Herb Chicken Salad', 'Salads & Bowls', 'Char-grilled herb chicken breast over baby kale, cherry tomatoes & avocado.', 279, 339, 329, 315, 0, 1, 12, 'assets/images/food-salad.svg'],
    [hotelIds[5], 'Avocado Sourdough Toast', 'Light Bites', 'Smashed Hass avocado, chili flakes, and poached egg/microgreens on sourdough.', 219, 269, 259, 249, 1, 0, 8, 'assets/images/food-naan.svg'],
    [hotelIds[5], 'Berry Acai Protein Smoothie', 'Smoothies', 'Organic acai berries, banana, almond milk, and plant protein blend.', 169, 209, 199, 189, 1, 1, 5, 'assets/images/food-drink.svg']
  ];

  const insertMenu = db.prepare(`
    INSERT INTO menu_items (hotel_id, name, category, description, price, zomato_price, swiggy_price, eatsure_price, is_veg, is_bestseller, prep_mins, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of menuItemsData) {
    insertMenu.run(...item);
  }

  console.log('Database seeded with 6 hotels, 29 menu items, demo customers, and delivery partners.');
}

if (require.main === module) {
  initializeDatabase();
  console.log('Database initialization complete.');
}

module.exports = { initializeDatabase };
