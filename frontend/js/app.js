(() => {
  const state = {
    hotels: [],
    selectedHotel: null,
    currentMenu: [],
    vegOnly: false,
    cuisineFilter: 'all',
    searchQuery: '',
    cart: {
      hotelId: null,
      hotelName: '',
      items: [] // { id, name, price, zomato_price, swiggy_price, image_url, quantity }
    },
    checkout: {
      addressId: null,
      paymentMethod: 'UPI Payment (Google Pay, PhonePe, Paytm)',
      upiApp: 'Google Pay',
      upiId: 'aarav@okaxis',
      cardNumber: '4532 •••• •••• 8910',
      cardExpiry: '08/29',
      cardCvv: '123',
      netBankingBank: 'HDFC Bank',
      deliveryTimeOption: 'Standard Delivery (25-35 mins)',
      scheduledSlot: 'Today, 8:00 PM - 8:30 PM',
      promoCode: '',
      showAddAddress: false,
      paymentPinVerified: false
    }
  };

  const PAYMENT_METHODS = [
    { name: 'UPI Payment (Google Pay, PhonePe, Paytm)', discountPct: 10, badge: '10% OFF' },
    { name: 'Credit Card', discountPct: 8, badge: '8% OFF' },
    { name: 'Debit Card', discountPct: 5, badge: '5% OFF' },
    { name: 'Net Banking', discountPct: 7, badge: '7% OFF' },
    { name: 'Cash on Delivery (COD)', discountPct: 0, badge: 'No Discount' }
  ];

  function loadCartFromStorage() {
    try {
      const saved = localStorage.getItem('fe_cart');
      if (saved) state.cart = JSON.parse(saved);
    } catch {
      // ignore corrupted cart
    }
  }

  function saveCartToStorage() {
    localStorage.setItem('fe_cart', JSON.stringify(state.cart));
    updateCartBadges();
  }

  function updateCartBadges() {
    const totalCount = state.cart.items.reduce((acc, i) => acc + i.quantity, 0);
    const subtotal = state.cart.items.reduce((acc, i) => acc + i.price * i.quantity, 0);
    document.getElementById('navCartCount').textContent = totalCount;

    const mobileBar = document.getElementById('mobileCartBar');
    if (totalCount > 0) {
      mobileBar.classList.remove('hidden');
      document.getElementById('mobileCartText').textContent = `${totalCount} item${totalCount > 1 ? 's' : ''} • ₹${subtotal}`;
    } else {
      mobileBar.classList.add('hidden');
    }
  }

  function showView(viewId) {
    ['homeView', 'menuView', 'ordersView'].forEach((id) => {
      document.getElementById(id).classList.toggle('hidden', id !== viewId);
    });
    if (viewId !== 'ordersView') {
      OrderTracking.stopPolling();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function fetchHotels() {
    const params = new URLSearchParams();
    if (state.searchQuery) params.set('search', state.searchQuery);
    if (state.cuisineFilter !== 'all') params.set('cuisine', state.cuisineFilter);

    const data = await apiRequest(`/hotels?${params.toString()}`);
    state.hotels = data.hotels || [];
    renderHotels();
  }

  function renderHotels() {
    const grid = document.getElementById('hotelsGrid');
    if (state.hotels.length === 0) {
      grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:var(--text-muted);">No hotels match your search. Try clearing filters!</div>`;
      return;
    }

    grid.innerHTML = state.hotels.map((hotel) => `
      <article class="hotel-card" data-hotel-id="${hotel.id}">
        <div class="hotel-img-wrap">
          <img src="${hotel.image_url}" alt="${hotel.name}" />
          ${hotel.badge ? `<span class="hotel-badge">${hotel.badge}</span>` : ''}
          <span class="hotel-rating">★ ${hotel.rating}</span>
        </div>
        <div class="hotel-body">
          <h3>${hotel.name}</h3>
          <div class="hotel-cuisine">${hotel.cuisine}</div>
          <p class="hotel-desc">${hotel.description}</p>
          <div class="hotel-meta">
            <span>⏱ ${hotel.delivery_time_mins} mins</span>
            <span>₹${hotel.price_for_two} for two</span>
            <span style="color:var(--primary); font-weight:800;">View Menu →</span>
          </div>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('.hotel-card').forEach((card) => {
      card.addEventListener('click', () => openHotelMenu(Number(card.dataset.hotelId)));
    });
  }

  async function openHotelMenu(hotelId) {
    const data = await apiRequest(`/hotels/${hotelId}`);
    state.selectedHotel = data.hotel;
    state.currentMenu = data.menu || [];
    state.vegOnly = false;
    document.getElementById('filterAllMenu').classList.add('active');
    document.getElementById('filterVegMenu').classList.remove('active');

    renderHotelMenu();
    showView('menuView');
  }

  function getCartQty(itemId) {
    const found = state.cart.items.find((i) => i.id === itemId);
    return found ? found.quantity : 0;
  }

  function renderHotelMenu() {
    const h = state.selectedHotel;
    document.getElementById('menuHotelHeader').innerHTML = `
      <img src="${h.image_url}" alt="${h.name}" />
      <div>
        <div style="display:flex; align-items:center; gap:0.65rem; flex-wrap:wrap; margin-bottom:0.35rem;">
          <h1 style="font-size:1.65rem; font-weight:800;">${h.name}</h1>
          <span class="hotel-rating" style="position:static;">★ ${h.rating}</span>
          ${h.badge ? `<span class="promo-tag" style="padding:0.2rem 0.65rem; color:#065f46; border-color:#10b981;">${h.badge}</span>` : ''}
        </div>
        <div class="hotel-cuisine" style="font-size:0.92rem;">${h.cuisine}</div>
        <p style="color:var(--text-muted); font-size:0.9rem; margin:0.45rem 0 0.75rem;">${h.description}</p>
        <div style="display:flex; gap:1.25rem; flex-wrap:wrap; font-size:0.85rem; font-weight:600; color:var(--text-muted);">
          <span>📍 ${h.address}</span>
          <span>⏱ ${h.delivery_time_mins} mins</span>
          <span>💰 ₹${h.price_for_two} for two</span>
        </div>
      </div>
    `;

    const filtered = state.vegOnly ? state.currentMenu.filter((m) => m.is_veg) : state.currentMenu;
    const menuGrid = document.getElementById('menuGrid');

    menuGrid.innerHTML = filtered.map((item) => {
      const qty = getCartQty(item.id);
      const saveZomato = Math.max(0, item.zomato_price - item.price);
      const saveSwiggy = Math.max(0, item.swiggy_price - item.price);

      return `
        <article class="food-card">
          <div class="food-img-wrap">
            <img src="${item.image_url}" alt="${item.name}" />
            <span class="veg-badge">
              <span class="veg-dot ${item.is_veg ? 'veg' : 'nonveg'}"></span>
              ${item.is_veg ? 'VEG' : 'NON-VEG'}
            </span>
            ${item.is_bestseller ? `<span class="bestseller-tag">🔥 Bestseller</span>` : ''}
          </div>
          <div class="food-body">
            <div class="food-title-row">
              <div>
                <h4>${item.name}</h4>
                <span style="font-size:0.75rem; color:var(--text-light);">${item.category} • ⏱ ${item.prep_mins}m</span>
              </div>
              <div class="food-price">₹${item.price}</div>
            </div>
            <p class="food-desc">${item.description}</p>

            <div class="price-compare-strip">
              <div class="compare-top">
                <span>💸 Save ₹${saveZomato} vs Zomato</span>
                <button type="button" class="btn btn-sm" style="padding:0.15rem 0.5rem; font-size:0.72rem; background:#fff; border:1px solid #10b981; color:#065f46;" data-compare-id="${item.id}">
                  Compare All
                </button>
              </div>
              <div class="compare-competitors">
                <span>Zomato: <s>₹${item.zomato_price}</s></span>
                <span>Swiggy: <s>₹${item.swiggy_price}</s> (Save ₹${saveSwiggy})</span>
              </div>
            </div>

            <div class="food-actions">
              ${qty === 0 ? `
                <button type="button" class="btn btn-primary" style="width:100%;" data-add-item="${item.id}">
                  + Add to Cart • ₹${item.price}
                </button>
              ` : `
                <span style="font-size:0.84rem; font-weight:700; color:var(--success);">✓ In Cart (₹${item.price * qty})</span>
                <div class="qty-stepper">
                  <button type="button" data-dec-item="${item.id}">−</button>
                  <span>${qty}</span>
                  <button type="button" data-inc-item="${item.id}">+</button>
                </div>
              `}
            </div>
          </div>
        </article>
      `;
    }).join('');

    menuGrid.querySelectorAll('[data-add-item]').forEach((btn) => {
      btn.addEventListener('click', () => addItemToCart(Number(btn.dataset.addItem)));
    });
    menuGrid.querySelectorAll('[data-inc-item]').forEach((btn) => {
      btn.addEventListener('click', () => updateCartQty(Number(btn.dataset.incItem), 1));
    });
    menuGrid.querySelectorAll('[data-dec-item]').forEach((btn) => {
      btn.addEventListener('click', () => updateCartQty(Number(btn.dataset.decItem), -1));
    });
    menuGrid.querySelectorAll('[data-compare-id]').forEach((btn) => {
      btn.addEventListener('click', () => openPriceCompareModal(Number(btn.dataset.compareId)));
    });
  }

  function addItemToCart(itemId) {
    const item = state.currentMenu.find((m) => m.id === itemId);
    if (!item || !state.selectedHotel) return;

    if (state.cart.hotelId && state.cart.hotelId !== state.selectedHotel.id && state.cart.items.length > 0) {
      const replace = confirm(
        `Your cart currently has items from "${state.cart.hotelName}". Replace cart with items from "${state.selectedHotel.name}"?`
      );
      if (!replace) return;
      state.cart.items = [];
    }

    state.cart.hotelId = state.selectedHotel.id;
    state.cart.hotelName = state.selectedHotel.name;

    const existing = state.cart.items.find((i) => i.id === item.id);
    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.items.push({
        id: item.id,
        name: item.name,
        price: item.price,
        zomato_price: item.zomato_price,
        swiggy_price: item.swiggy_price,
        image_url: item.image_url,
        quantity: 1
      });
    }

    saveCartToStorage();
    renderHotelMenu();
    CustomerAuth.showToast(`Added "${item.name}" to cart!`);
  }

  function updateCartQty(itemId, delta) {
    const idx = state.cart.items.findIndex((i) => i.id === itemId);
    if (idx === -1) return;

    state.cart.items[idx].quantity += delta;
    if (state.cart.items[idx].quantity <= 0) {
      state.cart.items.splice(idx, 1);
    }
    if (state.cart.items.length === 0) {
      state.cart.hotelId = null;
      state.cart.hotelName = '';
    }

    saveCartToStorage();
    if (!document.getElementById('menuView').classList.contains('hidden')) {
      renderHotelMenu();
    }
    if (!document.getElementById('cartDrawerBackdrop').classList.contains('hidden')) {
      renderCartDrawer();
    }
  }

  function openPriceCompareModal(itemId) {
    const item = state.currentMenu.find((m) => m.id === itemId);
    if (!item) return;

    const rows = item.comparisons.map((c) => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:0.75rem 0.9rem; border-radius:12px; margin-bottom:0.55rem; border:1.5px solid ${c.is_cheapest ? '#10b981' : 'var(--border)'}; background:${c.is_cheapest ? 'var(--success-bg)' : '#fff'};">
        <div>
          <strong style="color:${c.is_cheapest ? '#065f46' : 'var(--text-main)'};">${c.platform}</strong>
          ${c.is_cheapest ? '<span style="font-size:0.74rem; margin-left:0.4rem; background:#10b981; color:#fff; padding:0.15rem 0.45rem; border-radius:999px;">BEST PRICE</span>' : ''}
        </div>
        <div style="text-align:right;">
          <strong style="font-size:1.05rem;">₹${c.price}</strong>
          ${!c.is_cheapest ? `<div style="font-size:0.74rem; color:#dc2626;">+₹${c.savings} costlier</div>` : '<div style="font-size:0.74rem; color:#059669;">Lowest guaranteed</div>'}
        </div>
      </div>
    `).join('');

    document.getElementById('compareModalContent').innerHTML = `
      <div style="display:flex; align-items:center; gap:0.85rem; margin-bottom:1rem;">
        <img src="${item.image_url}" style="width:68px; height:68px; border-radius:12px; object-fit:cover;" />
        <div>
          <h3 style="font-weight:800;">${item.name}</h3>
          <p style="font-size:0.82rem; color:var(--text-muted);">Live Price Comparison across Food Delivery Apps</p>
        </div>
      </div>
      ${rows}
      <button class="btn btn-primary" style="width:100%; margin-top:0.5rem;" id="compareAddBtn">
        + Add to Cart at ₹${item.price}
      </button>
    `;

    document.getElementById('compareModalBackdrop').classList.remove('hidden');
    document.getElementById('compareAddBtn').addEventListener('click', () => {
      addItemToCart(item.id);
      document.getElementById('compareModalBackdrop').classList.add('hidden');
    });
  }

  function calculateTotals() {
    const subtotal = Number(state.cart.items.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2));
    const zomatoTotal = state.cart.items.reduce((s, i) => s + i.zomato_price * i.quantity, 0);
    const swiggyTotal = state.cart.items.reduce((s, i) => s + i.swiggy_price * i.quantity, 0);

    let deliveryFee = subtotal >= 499 ? 0 : 29;
    if (state.checkout.deliveryTimeOption === 'Express Priority (15-20 mins)') deliveryFee = 49;
    else if (state.checkout.deliveryTimeOption === 'Scheduled Delivery') deliveryFee = 19;

    const tax = Number((subtotal * 0.05).toFixed(2));
    const grossBeforeDiscount = Number((subtotal + deliveryFee + tax).toFixed(2));

    const payObj = PAYMENT_METHODS.find((p) => p.name === state.checkout.paymentMethod) || PAYMENT_METHODS[0];
    const discountPct = payObj.discountPct;
    const paymentDiscount = Number((grossBeforeDiscount * (discountPct / 100)).toFixed(2));
    const promoDiscount = state.checkout.promoCode.trim().toUpperCase() === 'FEAST50' && subtotal >= 250 ? 50 : 0;
    const totalDiscount = Number((paymentDiscount + promoDiscount).toFixed(2));
    const grandTotal = Math.max(0, Number((grossBeforeDiscount - totalDiscount).toFixed(2)));

    return {
      subtotal,
      deliveryFee,
      tax,
      discountPct,
      paymentDiscount,
      promoDiscount,
      totalDiscount,
      grandTotal,
      savingsZomato: Math.max(0, zomatoTotal - subtotal),
      savingsSwiggy: Math.max(0, swiggyTotal - subtotal)
    };
  }

  function renderCartDrawer() {
    const bodyEl = document.getElementById('cartDrawerBody');
    const footerEl = document.getElementById('cartDrawerFooter');
    document.getElementById('cartHotelName').textContent = state.cart.hotelName || 'Empty Cart';

    if (state.cart.items.length === 0) {
      bodyEl.innerHTML = `
        <div style="text-align:center; padding:3.5rem 1rem;">
          <div style="font-size:3rem; margin-bottom:0.75rem;">🛒</div>
          <h4 style="font-weight:800;">Your cart is empty</h4>
          <p style="color:var(--text-muted); font-size:0.88rem; margin-top:0.35rem;">Explore our hotels and add delicious dishes to get started!</p>
        </div>
      `;
      footerEl.innerHTML = `<button class="btn btn-outline" style="width:100%;" id="emptyCartBrowseBtn">Browse Hotels</button>`;
      document.getElementById('emptyCartBrowseBtn').addEventListener('click', closeCartDrawer);
      return;
    }

    const user = CustomerAuth.getUser();
    const addresses = CustomerAuth.getAddresses();
    if (addresses.length > 0 && !addresses.some((a) => a.id === state.checkout.addressId)) {
      state.checkout.addressId = addresses[0].id;
    }

    const totals = calculateTotals();

    const itemsHtml = state.cart.items.map((item) => `
      <div class="cart-item">
        <img src="${item.image_url}" alt="${item.name}" />
        <div class="cart-item-info">
          <h5>${item.name}</h5>
          <p>₹${item.price} × ${item.quantity} = <strong>₹${item.price * item.quantity}</strong></p>
        </div>
        <div class="qty-stepper">
          <button type="button" data-cart-dec="${item.id}">−</button>
          <span>${item.quantity}</span>
          <button type="button" data-cart-inc="${item.id}">+</button>
        </div>
      </div>
    `).join('');

    const addressBlockHtml = !user ? `
      <div class="checkout-block" style="background:#fff7ed; border-color:#fed7aa;">
        <h4>📍 Delivery Address</h4>
        <p style="font-size:0.83rem; color:var(--text-muted); margin-bottom:0.65rem;">Please log in to select your saved delivery address or add a new one.</p>
        <button type="button" class="btn btn-primary btn-sm" id="cartLoginPromptBtn">Login / Quick Demo Login</button>
      </div>
    ` : `
      <div class="checkout-block">
        <h4>
          <span>📍 Select Delivery Address</span>
          <button type="button" class="btn btn-soft btn-sm" id="toggleNewAddrBtn">${state.checkout.showAddAddress ? 'Cancel' : '+ New Address'}</button>
        </h4>
        ${state.checkout.showAddAddress ? `
          <div style="background:#fff; padding:0.75rem; border-radius:10px; border:1px solid var(--border); margin-bottom:0.65rem;">
            <div class="form-group">
              <label>Label (Home / Work / Hostel)</label>
              <input type="text" id="newAddrLabel" placeholder="e.g. Home" />
            </div>
            <div class="form-group">
              <label>Full Street Address</label>
              <input type="text" id="newAddrStreet" placeholder="Flat / House No, Street, Area" />
            </div>
            <div class="form-group">
              <label>Landmark & City</label>
              <input type="text" id="newAddrLandmark" placeholder="Near Metro, Bengaluru" />
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="saveNewAddrBtn" style="width:100%;">Save Address</button>
          </div>
        ` : ''}
        <div style="display:grid; gap:0.45rem;">
          ${addresses.map((addr) => `
            <div class="option-card ${state.checkout.addressId === addr.id ? 'selected' : ''}" data-select-addr="${addr.id}">
              <div style="font-weight:700;">${addr.label}</div>
              <div style="font-size:0.78rem; color:var(--text-muted);">${addr.full_address}, ${addr.city}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    const deliveryTimeOptions = [
      'Standard Delivery (25-35 mins)',
      'Express Priority (15-20 mins)',
      'Scheduled Delivery'
    ];
    const scheduledSlots = [
      'Today, 1:00 PM - 1:30 PM',
      'Today, 5:30 PM - 6:00 PM',
      'Today, 8:00 PM - 8:30 PM',
      'Tomorrow, 12:30 PM - 1:00 PM'
    ];

    const renderSimulatedPayInputs = () => {
      const m = state.checkout.paymentMethod;
      if (m.startsWith('UPI')) {
        return `
          <div class="sim-pay-box">
            <div style="font-weight:700; color:var(--text-main);">📱 Simulated UPI Details</div>
            <div class="sim-pay-row">
              <div>
                <label style="font-size:0.74rem; color:var(--text-muted);">UPI App</label>
                <select id="simUpiApp">
                  ${['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'].map((a) => `<option value="${a}" ${state.checkout.upiApp === a ? 'selected' : ''}>${a}</option>`).join('')}
                </select>
              </div>
              <div>
                <label style="font-size:0.74rem; color:var(--text-muted);">UPI ID</label>
                <input type="text" id="simUpiId" value="${state.checkout.upiId}" placeholder="name@okaxis" />
              </div>
            </div>
            <p style="font-size:0.75rem;color:var(--text-muted);margin-top:0.55rem;">After selecting your UPI app and entering the UPI ID, tap Place Order to continue to the secure demo PIN step.</p>
          </div>
        `;
      }
      if (m === 'Credit Card' || m === 'Debit Card') {
        return `
          <div class="sim-pay-box">
            <div style="font-weight:700; color:var(--text-main);">💳 Simulated ${m} Details</div>
            <div style="margin-top:0.35rem;">
              <label style="font-size:0.74rem; color:var(--text-muted);">Card Number</label>
              <input type="text" id="simCardNum" value="${state.checkout.cardNumber}" placeholder="4532 •••• •••• 8910" />
            </div>
            <div class="sim-pay-row">
              <div>
                <label style="font-size:0.74rem; color:var(--text-muted);">Expiry</label>
                <input type="text" id="simCardExp" value="${state.checkout.cardExpiry}" placeholder="MM/YY" />
              </div>
              <div>
                <label style="font-size:0.74rem; color:var(--text-muted);">CVV</label>
                <input type="password" id="simCardCvv" value="${state.checkout.cardCvv}" placeholder="123" />
              </div>
            </div>
          </div>
        `;
      }
      if (m === 'Net Banking') {
        return `
          <div class="sim-pay-box">
            <div style="font-weight:700; color:var(--text-main);">🏦 Simulated Net Banking</div>
            <label style="font-size:0.74rem; color:var(--text-muted); display:block; margin-top:0.3rem;">Choose Bank</label>
            <select id="simBankSelect">
              ${['HDFC Bank', 'State Bank of India (SBI)', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra'].map((b) => `<option value="${b}" ${state.checkout.netBankingBank === b ? 'selected' : ''}>${b}</option>`).join('')}
            </select>
          </div>
        `;
      }
      return `
        <div class="sim-pay-box" style="background:#fffbeb; border-color:#fde68a;">
          <strong style="color:#92400e;">💵 Cash on Delivery (COD)</strong>
          <p style="color:#78350f; margin-top:0.2rem;">Pay at your doorstep. Tip: Switch to UPI (10% OFF) or Card to save instantly!</p>
        </div>
      `;
    };

    bodyEl.innerHTML = `
      <div>${itemsHtml}</div>

      <div style="display:flex; gap:0.5rem; margin-top:0.9rem;">
        <input type="text" id="promoInput" placeholder="Promo code (try FEAST50)" value="${state.checkout.promoCode}" style="flex:1; padding:0.5rem 0.75rem; border:1.5px solid var(--border); border-radius:10px; font-size:0.85rem;" />
        <button type="button" class="btn btn-dark btn-sm" id="applyPromoBtn">Apply</button>
      </div>

      ${addressBlockHtml}

      <div class="checkout-block">
        <h4>🕒 Select Order Delivery Time</h4>
        <div class="option-grid">
          ${deliveryTimeOptions.map((opt) => `
            <div class="option-card ${state.checkout.deliveryTimeOption === opt ? 'selected' : ''}" data-delivery-opt="${opt}">
              ${opt}
            </div>
          `).join('')}
        </div>
        ${state.checkout.deliveryTimeOption === 'Scheduled Delivery' ? `
          <div class="form-group" style="margin-top:0.65rem; margin-bottom:0;">
            <label>Choose Time Slot</label>
            <select id="scheduledSlotSelect">
              ${scheduledSlots.map((slot) => `<option value="${slot}" ${state.checkout.scheduledSlot === slot ? 'selected' : ''}>${slot}</option>`).join('')}
            </select>
          </div>
        ` : ''}
      </div>

      <div class="checkout-block">
        <h4>💳 Select Payment Option <span style="font-size:0.74rem; color:var(--success);">Auto Discount</span></h4>
        <div style="display:grid; gap:0.45rem;">
          ${PAYMENT_METHODS.map((pay) => `
            <div class="option-card ${state.checkout.paymentMethod === pay.name ? 'selected' : ''}" data-payment-opt="${pay.name}" style="display:flex; justify-content:space-between; align-items:center;">
              <span>${pay.name}</span>
              <span class="pay-discount-pill ${pay.discountPct === 0 ? 'none' : ''}">${pay.badge}</span>
            </div>
          `).join('')}
        </div>
        ${renderSimulatedPayInputs()}
        <p style="font-size:0.72rem; color:var(--text-light); margin-top:0.45rem;">* Simulated payment processing (no real gateway charge).</p>
      </div>

      <div class="bill-summary">
        <h4 style="font-size:0.95rem; font-weight:800; margin-bottom:0.6rem;">🧾 Payment Summary</h4>
        <div class="bill-row"><span>Total Food Price</span><span>₹${totals.subtotal.toFixed(2)}</span></div>
        <div class="bill-row"><span>GST (5%)</span><span>₹${totals.tax.toFixed(2)}</span></div>
        <div class="bill-row"><span>Delivery Fee</span><span>${totals.deliveryFee === 0 ? '<strong style="color:var(--success)">FREE</strong>' : '₹' + totals.deliveryFee.toFixed(2)}</span></div>
        <div class="bill-row"><span>Payment Method</span><strong>${state.checkout.paymentMethod.startsWith('UPI') ? 'UPI Payment' : state.checkout.paymentMethod}</strong></div>
        <div class="bill-row" style="color:var(--success); font-weight:700;"><span>Discount Percentage</span><span>${totals.discountPct}% OFF</span></div>
        <div class="bill-row" style="color:var(--success); font-weight:700;"><span>Discount Amount</span><span>−₹${totals.paymentDiscount.toFixed(2)}</span></div>
        ${totals.promoDiscount > 0 ? `<div class="bill-row" style="color:var(--success);"><span>Promo Discount (FEAST50)</span><span>−₹${totals.promoDiscount.toFixed(2)}</span></div>` : ''}
        <div class="bill-row total"><span>Final Payable Amount</span><span>₹${totals.grandTotal.toFixed(2)}</span></div>
        ${totals.totalDiscount > 0 ? `
          <div class="savings-banner">
            🎉 Congratulations! You saved ₹${totals.totalDiscount.toFixed(2)} on this order!
            <div style="font-size:0.75rem; font-weight:600; margin-top:0.2rem;">Plus ₹${totals.savingsZomato} cheaper than Zomato & ₹${totals.savingsSwiggy} vs Swiggy</div>
          </div>
        ` : `
          <div class="savings-banner" style="background:#fffbeb; color:#92400e; border-color:#fde68a;">
            💡 Select UPI (10% OFF) or Card to unlock instant extra savings!
          </div>
        `}
      </div>
    `;

    const isCod = state.checkout.paymentMethod === 'Cash on Delivery (COD)';
    footerEl.innerHTML = `
      <button type="button" class="btn btn-primary" style="width:100%; padding:0.9rem; font-size:1rem;" id="placeOrderBtn">
        ${isCod ? `Place Order (COD) • ₹${totals.grandTotal.toFixed(2)}` : `Place Order / Pay Now (Simulated) • ₹${totals.grandTotal.toFixed(2)}`} →
      </button>
    `;

    // Bind cart drawer events
    bodyEl.querySelectorAll('[data-cart-inc]').forEach((b) => b.addEventListener('click', () => updateCartQty(Number(b.dataset.cartInc), 1)));
    bodyEl.querySelectorAll('[data-cart-dec]').forEach((b) => b.addEventListener('click', () => updateCartQty(Number(b.dataset.cartDec), -1)));

    const loginBtn = document.getElementById('cartLoginPromptBtn');
    if (loginBtn) loginBtn.addEventListener('click', () => CustomerAuth.openModal());

    const toggleAddrBtn = document.getElementById('toggleNewAddrBtn');
    if (toggleAddrBtn) {
      toggleAddrBtn.addEventListener('click', () => {
        state.checkout.showAddAddress = !state.checkout.showAddAddress;
        renderCartDrawer();
      });
    }

    const saveAddrBtn = document.getElementById('saveNewAddrBtn');
    if (saveAddrBtn) {
      saveAddrBtn.addEventListener('click', async () => {
        const label = document.getElementById('newAddrLabel').value.trim();
        const full_address = document.getElementById('newAddrStreet').value.trim();
        const landmark = document.getElementById('newAddrLandmark').value.trim();
        if (!label || !full_address) {
          CustomerAuth.showToast('Please enter label and street address.');
          return;
        }
        try {
          const added = await CustomerAuth.addAddress({ label, full_address, landmark, city: 'Bengaluru', is_default: true });
          state.checkout.addressId = added.id;
          state.checkout.showAddAddress = false;
          renderCartDrawer();
          CustomerAuth.showToast('New address saved!');
        } catch (err) {
          CustomerAuth.showToast(err.message);
        }
      });
    }

    bodyEl.querySelectorAll('[data-select-addr]').forEach((el) => {
      el.addEventListener('click', () => {
        state.checkout.addressId = Number(el.dataset.selectAddr);
        renderCartDrawer();
      });
    });

    bodyEl.querySelectorAll('[data-delivery-opt]').forEach((el) => {
      el.addEventListener('click', () => {
        state.checkout.deliveryTimeOption = el.dataset.deliveryOpt;
        renderCartDrawer();
      });
    });

    const slotSelect = document.getElementById('scheduledSlotSelect');
    if (slotSelect) {
      slotSelect.addEventListener('change', () => {
        state.checkout.scheduledSlot = slotSelect.value;
      });
    }

    bodyEl.querySelectorAll('[data-payment-opt]').forEach((el) => {
      el.addEventListener('click', () => {
        state.checkout.paymentMethod = el.dataset.paymentOpt;
        renderCartDrawer();
      });
    });

    const simUpiApp = document.getElementById('simUpiApp');
    if (simUpiApp) simUpiApp.addEventListener('change', (e) => { state.checkout.upiApp = e.target.value; });
    const simUpiId = document.getElementById('simUpiId');
    if (simUpiId) simUpiId.addEventListener('input', (e) => { state.checkout.upiId = e.target.value; });
    const simCardNum = document.getElementById('simCardNum');
    if (simCardNum) simCardNum.addEventListener('input', (e) => { state.checkout.cardNumber = e.target.value; });
    const simCardExp = document.getElementById('simCardExp');
    if (simCardExp) simCardExp.addEventListener('input', (e) => { state.checkout.cardExpiry = e.target.value; });
    const simCardCvv = document.getElementById('simCardCvv');
    if (simCardCvv) simCardCvv.addEventListener('input', (e) => { state.checkout.cardCvv = e.target.value; });
    const simBankSelect = document.getElementById('simBankSelect');
    if (simBankSelect) simBankSelect.addEventListener('change', (e) => { state.checkout.netBankingBank = e.target.value; });

    document.getElementById('applyPromoBtn').addEventListener('click', () => {
      state.checkout.promoCode = document.getElementById('promoInput').value.trim();
      renderCartDrawer();
      if (state.checkout.promoCode.toUpperCase() === 'FEAST50') {
        CustomerAuth.showToast('Promo code FEAST50 applied (₹50 off orders ₹250+)!');
      } else {
        CustomerAuth.showToast('Try code FEAST50 on orders ₹250+');
      }
    });

    document.getElementById('placeOrderBtn').addEventListener('click', placeOrder);
  }

  function showDemoPinPrompt() {
    const existing = document.getElementById('demoPinBackdrop');
    if (existing) existing.remove();
    const backdrop = document.createElement('div');
    backdrop.id = 'demoPinBackdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.65);z-index:10000;display:grid;place-items:center;padding:1rem;';
    backdrop.innerHTML = `
      <div style="background:#fff;border-radius:20px;padding:1.5rem;width:min(100%,390px);box-shadow:0 20px 60px rgba(0,0,0,.25);">
        <div style="font-size:2rem;text-align:center;">🔐</div>
        <h2 style="text-align:center;margin:.35rem 0;">Enter UPI PIN</h2>
        <p style="text-align:center;color:#64748b;font-size:.88rem;margin-bottom:1rem;">Demo payment confirmation for ${state.checkout.upiApp}. No real money will be charged.</p>
        <label for="demoPaymentPin" style="font-weight:700;font-size:.85rem;">4-digit demo PIN</label>
        <input id="demoPaymentPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Enter 1234" style="width:100%;padding:.85rem;border:1px solid #cbd5e1;border-radius:10px;margin:.4rem 0;letter-spacing:.4rem;text-align:center;font-size:1.2rem;" />
        <p id="demoPinError" style="color:#dc2626;font-size:.8rem;min-height:1.2rem;"></p>
        <div style="display:flex;gap:.6rem;margin-top:.5rem;">
          <button id="cancelDemoPin" class="btn btn-outline" style="flex:1;">Cancel</button>
          <button id="confirmDemoPin" class="btn btn-primary" style="flex:1;">Confirm & Pay</button>
        </div>
        <p style="font-size:.7rem;color:#94a3b8;text-align:center;margin-top:.8rem;">For this local demo only, use PIN 1234. Never enter your real UPI PIN in a demo website.</p>
      </div>`;
    document.body.appendChild(backdrop);
    document.getElementById('cancelDemoPin').addEventListener('click', () => backdrop.remove());
    document.getElementById('confirmDemoPin').addEventListener('click', () => {
      const pin = document.getElementById('demoPaymentPin').value;
      if (pin !== '1234') { document.getElementById('demoPinError').textContent = 'Incorrect demo PIN. Please enter 1234.'; return; }
      state.checkout.paymentPinVerified = true;
      backdrop.remove();
      CustomerAuth.showToast('Demo PIN verified. Processing payment...');
      placeOrder();
    });
    document.getElementById('demoPaymentPin').focus();
  }

  async function placeOrder() {
    const user = CustomerAuth.getUser();
    if (!user) {
      CustomerAuth.openModal();
      CustomerAuth.showToast('Please login first to place your order.');
      return;
    }

    if (!state.checkout.addressId) {
      CustomerAuth.showToast('Please select or add a delivery address.');
      return;
    }

    const isCod = state.checkout.paymentMethod === 'Cash on Delivery (COD)';
    if (!isCod && !state.checkout.paymentPinVerified) { showDemoPinPrompt(); return; }
    const btn = document.getElementById('placeOrderBtn');
    btn.disabled = true;
    btn.textContent = isCod ? 'Placing Order...' : 'Processing Online Payment...';

    const txnId = isCod ? '' : 'TXN-SIM-' + Math.floor(10000000 + Math.random() * 90000000);
    let paymentDetails = 'Cash on Delivery';
    if (state.checkout.paymentMethod.startsWith('UPI')) {
      paymentDetails = `${state.checkout.upiApp} (${state.checkout.upiId || 'verified@upi'}) • ${txnId} [Simulated]`;
    } else if (state.checkout.paymentMethod.includes('Card')) {
      paymentDetails = `${state.checkout.paymentMethod} ending ${state.checkout.cardNumber.slice(-4) || '8910'} • ${txnId} [Simulated]`;
    } else if (state.checkout.paymentMethod === 'Net Banking') {
      paymentDetails = `${state.checkout.netBankingBank} • ${txnId} [Simulated]`;
    }

    try {
      const payload = {
        hotel_id: state.cart.hotelId,
        items: state.cart.items.map((i) => ({ menu_item_id: i.id, quantity: i.quantity })),
        address_id: state.checkout.addressId,
        payment_method: state.checkout.paymentMethod,
        payment_details: paymentDetails,
        delivery_time_option: state.checkout.deliveryTimeOption,
        scheduled_slot: state.checkout.deliveryTimeOption === 'Scheduled Delivery' ? state.checkout.scheduledSlot : '',
        promo_code: state.checkout.promoCode
      };

      const res = await apiRequest('/orders', {
        method: 'POST',
        body: payload,
        role: 'customer'
      });

      // Clear cart
      state.cart = { hotelId: null, hotelName: '', items: [] };
      state.checkout.promoCode = '';
      state.checkout.paymentPinVerified = false;
      saveCartToStorage();
      closeCartDrawer();

      if (!isCod) {
        showOnlinePaymentSuccess(res.order, txnId);
      } else {
        showBeautifulOrderSuccess(res.order, false, '');
      }
    } catch (err) {
      CustomerAuth.showToast(err.message);
      btn.disabled = false;
      renderCartDrawer();
    }
  }

  function showOnlinePaymentSuccess(order, txnId) {
    document.getElementById('orderSuccessContent').innerHTML = `
      <div class="success-burst">
        <div class="success-check">✓</div>
        <div style="font-size:0.82rem; font-weight:800; color:var(--success); text-transform:uppercase; letter-spacing:0.06em;">
          💳 Online Payment Successful (Simulated)
        </div>
        <h2 style="font-size:1.65rem; font-weight:800; margin:0.35rem 0;">Payment Successful!</h2>
        <p style="color:var(--text-muted); font-size:0.92rem; margin-bottom:1rem;">
          ₹<strong>${Number(order.total_amount).toFixed(2)}</strong> received via <strong>${order.payment_method}</strong> (Simulated).
        </p>
        <div style="background:#dcfce7; border:1px solid #86efac; color:#166534; border-radius:12px; padding:0.75rem 1rem; font-size:0.85rem; font-weight:700; margin-bottom:1.1rem;">
          ✅ Transaction ID: ${txnId}<br/>
          <span style="font-weight:600; font-size:0.8rem;">Confirming your order with ${order.hotel_name}...</span>
        </div>
        <button type="button" class="btn btn-primary" style="width:100%;" id="proceedOrderReceiptBtn">
          Continue to Order Confirmation →
        </button>
      </div>
    `;
    document.getElementById('orderSuccessModalBackdrop').classList.remove('hidden');
    CustomerAuth.showToast(`Payment Successful! ₹${Number(order.total_amount).toFixed(2)} paid (Simulated).`);

    let moved = false;
    const goNext = () => {
      if (moved) return;
      moved = true;
      showBeautifulOrderSuccess(order, true, txnId);
    };

    document.getElementById('proceedOrderReceiptBtn').addEventListener('click', goNext);
    setTimeout(goNext, 1600);
  }

  function showBeautifulOrderSuccess(order, isOnlinePaid = false, txnId = '') {
    const paymentSaved = Number(order.payment_discount_amount || 0);
    const totalSaved = Number(order.discount_amount || 0);

    document.getElementById('orderSuccessContent').innerHTML = `
      <div class="success-burst">
        <div class="success-check">✓</div>
        <div style="font-size:0.82rem; font-weight:800; color:var(--success); text-transform:uppercase; letter-spacing:0.06em;">
          🎉 Order Placed Successfully!
        </div>
        <h2 style="font-size:1.65rem; font-weight:800; margin:0.35rem 0;">Bon Appétit! Your Feast is On!</h2>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:0.85rem;">
          Order <strong>#${order.order_code}</strong> from <strong>${order.hotel_name}</strong> is confirmed.
        </p>

        ${isOnlinePaid ? `
          <div style="background:#dcfce7; border:1px solid #86efac; color:#166534; border-radius:10px; padding:0.55rem 0.85rem; font-size:0.82rem; font-weight:800; margin-bottom:0.85rem;">
            ✅ Payment Successful (Simulated) • Ref: ${txnId}
          </div>
        ` : ''}

        <div style="background:var(--bg-muted); border:1px solid var(--border); border-radius:14px; padding:1rem; text-align:left; font-size:0.85rem; margin-bottom:1rem;">
          <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem;">
            <span style="color:var(--text-muted);">Order ID</span>
            <strong>#${order.order_code}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem;">
            <span style="color:var(--text-muted);">Estimated Time</span>
            <strong>⏱ ~${order.eta_mins} mins (${order.delivery_time_option})</strong>
          </div>
          <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem;">
            <span style="color:var(--text-muted);">Payment Method</span>
            <strong>${order.payment_method}</strong>
          </div>
          ${order.payment_details ? `
            <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem;">
              <span style="color:var(--text-muted);">Payment Info</span>
              <span style="font-weight:600;">${order.payment_details}</span>
            </div>
          ` : ''}
          <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem;">
            <span style="color:var(--text-muted);">Total Food Price + GST + Delivery</span>
            <span>₹${(Number(order.subtotal) + Number(order.tax_amount) + Number(order.delivery_fee)).toFixed(2)}</span>
          </div>
          ${totalSaved > 0 ? `
            <div style="display:flex; justify-content:space-between; margin-bottom:0.38rem; color:var(--success); font-weight:700;">
              <span>Payment Discount (${order.payment_discount_pct || 0}% OFF)</span>
              <span>−₹${totalSaved.toFixed(2)}</span>
            </div>
          ` : ''}
          <div style="display:flex; justify-content:space-between; padding-top:0.45rem; border-top:1px solid var(--border); font-size:0.98rem;">
            <strong>Final Payable Amount</strong>
            <strong style="color:var(--primary);">₹${Number(order.total_amount).toFixed(2)}</strong>
          </div>
          ${totalSaved > 0 || paymentSaved > 0 ? `
            <div style="margin-top:0.55rem; background:#dcfce7; color:#166534; padding:0.5rem; border-radius:10px; font-weight:800; text-align:center;">
              🎉 Congratulations! You saved ₹${totalSaved.toFixed(2)} on this order!
            </div>
          ` : ''}
        </div>

        <div style="display:flex; gap:0.65rem;">
          <button type="button" class="btn btn-primary" style="flex:1;" id="trackNowBtn">
            📡 Track Live Delivery
          </button>
          <button type="button" class="btn btn-outline" id="continueShoppingBtn">
            Home
          </button>
        </div>
      </div>
    `;

    document.getElementById('orderSuccessModalBackdrop').classList.remove('hidden');

    document.getElementById('trackNowBtn').addEventListener('click', () => {
      document.getElementById('orderSuccessModalBackdrop').classList.add('hidden');
      showView('ordersView');
      OrderTracking.loadAndRenderOrders();
    });

    document.getElementById('continueShoppingBtn').addEventListener('click', () => {
      document.getElementById('orderSuccessModalBackdrop').classList.add('hidden');
      showView('homeView');
    });
  }

  function openCartDrawer() {
    renderCartDrawer();
    document.getElementById('cartDrawerBackdrop').classList.remove('hidden');
  }

  function closeCartDrawer() {
    document.getElementById('cartDrawerBackdrop').classList.add('hidden');
  }

  function bindGlobalEvents() {
    document.getElementById('brandHomeBtn').addEventListener('click', () => showView('homeView'));
    document.getElementById('navHotelsBtn').addEventListener('click', () => showView('homeView'));
    document.getElementById('backToHotelsBtn').addEventListener('click', () => showView('homeView'));
    document.getElementById('ordersBackHomeBtn').addEventListener('click', () => showView('homeView'));

    document.getElementById('navOrdersBtn').addEventListener('click', () => {
      showView('ordersView');
      OrderTracking.loadAndRenderOrders();
    });

    document.getElementById('openCartBtn').addEventListener('click', openCartDrawer);
    document.getElementById('mobileCartBar').addEventListener('click', openCartDrawer);
    document.getElementById('closeCartBtn').addEventListener('click', closeCartDrawer);

    document.getElementById('closeCompareModalBtn').addEventListener('click', () => {
      document.getElementById('compareModalBackdrop').classList.add('hidden');
    });
    document.getElementById('closeSuccessModalBtn').addEventListener('click', () => {
      document.getElementById('orderSuccessModalBackdrop').classList.add('hidden');
    });

    document.getElementById('filterAllMenu').addEventListener('click', () => {
      state.vegOnly = false;
      document.getElementById('filterAllMenu').classList.add('active');
      document.getElementById('filterVegMenu').classList.remove('active');
      renderHotelMenu();
    });

    document.getElementById('filterVegMenu').addEventListener('click', () => {
      state.vegOnly = true;
      document.getElementById('filterVegMenu').classList.add('active');
      document.getElementById('filterAllMenu').classList.remove('active');
      renderHotelMenu();
    });

    document.querySelectorAll('#cuisineChips .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#cuisineChips .chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.cuisineFilter = chip.dataset.cuisine;
        fetchHotels();
      });
    });

    const handleSearch = (val) => {
      state.searchQuery = val.trim();
      showView('homeView');
      fetchHotels();
    };
    document.getElementById('globalSearchInput').addEventListener('input', (e) => handleSearch(e.target.value));
    document.getElementById('mobileSearchInput').addEventListener('input', (e) => handleSearch(e.target.value));

    window.addEventListener('fe:auth-changed', () => {
      if (!document.getElementById('cartDrawerBackdrop').classList.contains('hidden')) {
        renderCartDrawer();
      }
      if (!document.getElementById('ordersView').classList.contains('hidden')) {
        OrderTracking.loadAndRenderOrders();
      }
    });
  }

  async function init() {
    loadCartFromStorage();
    updateCartBadges();
    CustomerAuth.init();
    bindGlobalEvents();
    await CustomerAuth.restoreSession();
    await fetchHotels();
  }

  init();
})();
