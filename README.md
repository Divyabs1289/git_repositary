# 🍽️ FoodExpress — Full-Stack Food Order System

A complete, responsive full-stack web application built with **Node.js**, **Express**, **SQLite (`node:sqlite`)**, and modern **HTML5 / CSS3 / Vanilla JavaScript**.

---

## 📁 Project Structure

```text
food-order-system/
├── package.json
├── .env.example
├── .gitignore
├── README.md
├── database/
│   ├── schema.sql                # SQLite tables & constraints
│   └── food_order.db             # Auto-created & seeded on first start
├── backend/
│   ├── server.js                 # Express server & static frontend hosting
│   ├── config/
│   │   ├── db.js                 # SQLite database connection
│   │   └── initDb.js             # Schema runner & seed data initializer
│   ├── middleware/
│   │   └── auth.js               # Bearer token & role authorization
│   ├── utils/
│   │   └── geo.js                # Haversine GPS distance calculation
│   └── routes/
│       ├── auth.routes.js        # Login, register, profile & address management
│       ├── hotels.routes.js      # Hotels, distinct menus & price comparison
│       ├── orders.routes.js      # Order placement, live tracking & ratings
│       └── delivery.routes.js    # Delivery partner portal & nearest-order dispatch
└── frontend/
    ├── index.html                # Customer web app
    ├── delivery.html             # Separate Delivery Boy Dashboard
    ├── css/
    │   ├── variables.css
    │   ├── styles.css
    │   └── delivery.css
    ├── js/
    │   ├── api.js
    │   ├── auth.js
    │   ├── app.js
    │   ├── tracking.js
    │   └── delivery.js
    └── assets/
        └── images/               # Local SVG hotel & food illustrations
```

---

## ✨ Key Features

### 👤 Customer Features (`http://localhost:3000`)
- **Authentication**: Customer login, registration, and one-click demo login.
- **Hotels & Distinct Menus**: 6 curated hotels, each with its own unique menu, veg/non-veg filters, food images, and prices.
- **Competitor Price Comparison**: Live per-dish and cart-wide comparison against **Zomato**, **Swiggy**, and **EatSure** showing exact savings.
- **Smart Cart & Checkout**:
  - Add to cart & increase/decrease quantity (`−` / `+`) inline or inside the cart drawer.
  - Automatic real-time calculation of Subtotal, Delivery Fee, GST (5%), Promo Code (`FEAST50`), and Grand Total.
  - Saved delivery addresses + add new address form.
  - Multiple simulated payment options with **Meesho-style Automatic Discounts**:
    - **UPI Payment (Google Pay, PhonePe, Paytm)**: 10% automatic discount
    - **Credit Card**: 8% automatic discount
    - **Net Banking**: 7% automatic discount
    - **Debit Card**: 5% automatic discount
    - **Cash on Delivery (COD)**: No discount
  - Live **Payment Summary** (Total Food Price, GST, Delivery Fee, Payment Method, Discount %, Discount Amount, Final Payable Amount) + green savings highlight.
  - Delivery time selection (Standard 25–35 mins, Express Priority 15–20 mins, or Scheduled Time Slot).
- **Celebration Order Confirmation**: Animated order-placed modal with Order ID and savings summary.
- **Live Delivery Boy Tracking & Rating**:
  - Real-time SVG city map with moving delivery scooter marker, ETA, and GPS coordinates.
  - **Privacy Auto-Hide**: The moment delivery is completed (`DELIVERED`), live location tracking automatically disappears.
  - **Rate Delivery Partner**: Interactive 1–5 star rating, quick tags, and feedback comment.

### 🛵 Delivery Partner Dashboard (`http://localhost:3000/delivery.html`)
- **Separate Partner Portal** with independent login session (can be opened side-by-side with the Customer App).
- **Accept Nearest Order**: Sorts pending orders by live Haversine GPS distance and provides a one-click **Accept Nearest Order** button.
- **Live GPS Broadcast & Simulator**: Auto-simulate a live GPS ride from Hotel → Customer or step forward manually, then complete delivery.

---

## 🚀 Commands to Run in VS Code Terminal

```bash
cd "food-order-website"
npm install
npm start
```

Then open in your browser:
- **Customer App**: http://localhost:3000
- **Delivery Boy Dashboard**: http://localhost:3000/delivery.html

### Demo Credentials
- **Customer**: `aarav@example.com` / `password123`
- **Delivery Partner 1**: `rohan.delivery@example.com` / `password123`
- **Delivery Partner 2**: `arjun.delivery@example.com` / `password123`

## Demo UPI PIN payment flow
For online payment methods, the checkout now displays a demo PIN confirmation step before the order is submitted. In this local simulation, enter **1234** to see the payment-success screen and order confirmation. Any other PIN displays an error. This is only a UI demonstration: it does not connect to a bank or UPI provider, does not charge money, and must never collect a real UPI PIN.
