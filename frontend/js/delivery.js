(() => {
  let dashboardState = null;
  let simulationInterval = null;
  let refreshInterval = null;
  let isDelRegisterMode = false;

  function setDelAuthMode(register) {
    isDelRegisterMode = register;
    document.getElementById('delRegNameGroup').classList.toggle('hidden', !register);
    document.getElementById('delRegPhoneGroup').classList.toggle('hidden', !register);
    document.getElementById('delRegVehicleGroup').classList.toggle('hidden', !register);
    document.getElementById('delTabLoginBtn').classList.toggle('active', !register);
    document.getElementById('delTabRegisterBtn').classList.toggle('active', register);
    document.getElementById('delSubmitBtn').textContent = register ? 'Create Delivery Partner Account' : 'Sign In as Delivery Partner';
    document.getElementById('delAuthError').classList.add('hidden');
  }

  function showToast(msg) {
    const toast = document.getElementById('toastEl');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(window.__delToast);
    window.__delToast = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  function stopSimulation() {
    if (simulationInterval) {
      clearInterval(simulationInterval);
      simulationInterval = null;
    }
  }

  function setLoggedInView(isLoggedIn) {
    document.getElementById('delAuthView').classList.toggle('hidden', isLoggedIn);
    document.getElementById('delDashboardView').classList.toggle('hidden', !isLoggedIn);
    document.getElementById('delLogoutBtn').classList.toggle('hidden', !isLoggedIn);
  }

  async function loginPartner(email, password) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password, role: 'delivery' },
      role: 'delivery'
    });
    setAuthToken(data.token, 'delivery');
    setLoggedInView(true);
    await loadDashboard();
    startAutoRefresh();
    showToast(`Logged in as ${data.user.name}`);
  }

  async function logoutPartner() {
    stopSimulation();
    if (refreshInterval) clearInterval(refreshInterval);
    try {
      await apiRequest('/auth/logout', { method: 'POST', role: 'delivery' });
    } catch {
      // ignore
    }
    setAuthToken(null, 'delivery');
    setLoggedInView(false);
  }

  function startAutoRefresh() {
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(() => {
      if (getAuthToken('delivery') && !simulationInterval) {
        loadDashboard({ silent: true });
      }
    }, 5000);
  }

  async function loadDashboard({ silent = false } = {}) {
    try {
      const [dash, avail] = await Promise.all([
        apiRequest('/delivery/dashboard', { role: 'delivery' }),
        apiRequest('/delivery/available-orders', { role: 'delivery' })
      ]);
      dashboardState = { ...dash, availableOrders: avail.orders || [] };
      renderDashboard();
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setAuthToken(null, 'delivery');
        setLoggedInView(false);
      } else if (!silent) {
        showToast(err.message);
      }
    }
  }

  function renderActiveOrderMap(order) {
    const hLat = order.hotel_lat;
    const hLng = order.hotel_lng;
    const cLat = order.drop_lat;
    const cLng = order.drop_lng;
    const dLat = order.delivery_lat ?? hLat;
    const dLng = order.delivery_lng ?? hLng;

    const minLat = Math.min(hLat, cLat, dLat) - 0.004;
    const maxLat = Math.max(hLat, cLat, dLat) + 0.004;
    const minLng = Math.min(hLng, cLng, dLng) - 0.004;
    const maxLng = Math.max(hLng, cLng, dLng) + 0.004;

    const project = (lat, lng) => ({
      x: Math.round(65 + ((lng - minLng) / (maxLng - minLng || 0.01)) * 410),
      y: Math.round(40 + ((maxLat - lat) / (maxLat - minLat || 0.01)) * 140)
    });

    const hp = project(hLat, hLng);
    const cp = project(cLat, cLng);
    const rp = project(dLat, dLng);

    return `
      <svg class="live-map-canvas" viewBox="0 0 540 220" preserveAspectRatio="xMidYMid slice">
        <rect width="540" height="220" fill="#0b1120"/>
        <line x1="${hp.x}" y1="${hp.y}" x2="${cp.x}" y2="${cp.y}" stroke="#475569" stroke-width="4" stroke-dasharray="8 6"/>
        <line x1="${hp.x}" y1="${hp.y}" x2="${rp.x}" y2="${rp.y}" stroke="#10b981" stroke-width="4"/>
        <g transform="translate(${hp.x},${hp.y})">
          <circle r="12" fill="#ff4d2e" stroke="#fff" stroke-width="2"/>
          <text y="4" text-anchor="middle" font-size="11">🏨</text>
          <text y="25" text-anchor="middle" fill="#fca5a5" font-size="10" font-weight="700">Pickup</text>
        </g>
        <g transform="translate(${cp.x},${cp.y})">
          <circle r="12" fill="#10b981" stroke="#fff" stroke-width="2"/>
          <text y="4" text-anchor="middle" font-size="11">🏠</text>
          <text y="25" text-anchor="middle" fill="#6ee7b7" font-size="10" font-weight="700">Drop</text>
        </g>
        <g transform="translate(${rp.x},${rp.y})">
          <circle r="20" fill="#f59e0b" opacity="0.28">
            <animate attributeName="r" values="14;24;14" dur="1.6s" repeatCount="indefinite"/>
          </circle>
          <circle r="13" fill="#f59e0b" stroke="#0f172a" stroke-width="2"/>
          <text y="4" text-anchor="middle" font-size="13">🛵</text>
        </g>
      </svg>
    `;
  }

  function renderDashboard() {
    const { partner, activeOrder, availableOrders, completedOrders } = dashboardState;

    document.getElementById('delPartnerGreeting').textContent = `Hello, ${partner.name} 👋`;
    document.getElementById('delPartnerMeta').textContent =
      `${partner.vehicle_type} (${partner.vehicle_number}) • Current GPS: ${partner.current_lat.toFixed(4)}, ${partner.current_lng.toFixed(4)}`;

    const onlineBtn = document.getElementById('toggleOnlineBtn');
    onlineBtn.textContent = partner.is_online ? '🟢 Online (Receiving Orders)' : '🔴 Offline';
    onlineBtn.style.background = partner.is_online ? '#065f46' : '#7f1d1d';
    onlineBtn.style.color = '#fff';

    document.getElementById('delStatsGrid').innerHTML = `
      <div class="stat-tile">
        <div class="label">Partner Rating</div>
        <div class="value" style="color:#fbbf24;">★ ${partner.avg_rating} <small style="font-size:0.8rem; color:#94a3b8;">(${partner.total_ratings})</small></div>
      </div>
      <div class="stat-tile">
        <div class="label">Total Deliveries</div>
        <div class="value">${partner.total_deliveries}</div>
      </div>
      <div class="stat-tile">
        <div class="label">Nearby Pending Orders</div>
        <div class="value" style="color:#34d399;">${availableOrders.length}</div>
      </div>
      <div class="stat-tile">
        <div class="label">Active Delivery</div>
        <div class="value" style="color:${activeOrder ? '#fb923c' : '#94a3b8'};">${activeOrder ? '#' + activeOrder.order_code : 'None'}</div>
      </div>
    `;

    const activeSection = document.getElementById('activeDeliverySection');
    if (activeOrder) {
      const itemsText = (activeOrder.items || []).map((i) => `${i.quantity}× ${i.item_name}`).join(', ');
      activeSection.innerHTML = `
        <div class="del-card" style="border-color:#f59e0b; margin-bottom:1.5rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.85rem;">
            <div>
              <span class="status-pill status-${activeOrder.status}">${activeOrder.status.replace(/_/g, ' ')}</span>
              <h2 style="font-weight:800; margin-top:0.35rem;">Active Order #${activeOrder.order_code}</h2>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.8rem; color:#94a3b8;">Progress</div>
              <strong style="font-size:1.2rem; color:#34d399;">${activeOrder.progress_pct}% (ETA ~${activeOrder.eta_mins}m)</strong>
            </div>
          </div>

          <div style="background:#1e293b; padding:0.9rem; border-radius:12px; font-size:0.86rem; margin-bottom:1rem;">
            <div style="margin-bottom:0.4rem;">🏨 <strong>Pickup:</strong> ${activeOrder.hotel_name} — ${activeOrder.hotel_address}</div>
            <div style="margin-bottom:0.4rem;">🏠 <strong>Drop:</strong> ${activeOrder.customer_name} (${activeOrder.customer_phone}) — ${activeOrder.delivery_address}</div>
            <div>🍽️ <strong>Items:</strong> ${itemsText} • <strong>Collect/Paid:</strong> ₹${Number(activeOrder.total_amount).toFixed(2)} (${activeOrder.payment_method})</div>
          </div>

          ${renderActiveOrderMap(activeOrder)}

          <div style="display:flex; flex-wrap:wrap; gap:0.6rem; margin-top:0.9rem;">
            <button type="button" class="btn btn-primary btn-sm" id="simulateRideBtn">
              ${simulationInterval ? '⏸ Pause GPS Simulation' : '▶ Auto-Simulate Live GPS Ride'}
            </button>
            <button type="button" class="btn btn-outline btn-sm" style="background:#1e293b; color:#fff; border-color:#475569;" id="stepProgressBtn">
              🛵 Move +20% Closer
            </button>
            ${activeOrder.status === 'ACCEPTED' ? `
              <button type="button" class="btn btn-soft btn-sm" id="markPickedUpBtn">📦 Mark Picked Up</button>
            ` : ''}
            ${activeOrder.status !== 'DELIVERED' ? `
              <button type="button" class="btn btn-sm" style="background:#10b981; color:#022c22;" id="markDeliveredBtn">
                ✅ Complete Delivery (Stops Tracking)
              </button>
            ` : ''}
          </div>
        </div>
      `;

      document.getElementById('simulateRideBtn').addEventListener('click', () => toggleAutoSimulation(activeOrder));
      document.getElementById('stepProgressBtn').addEventListener('click', () => advanceOrderOneStep(activeOrder));
      const pickedBtn = document.getElementById('markPickedUpBtn');
      if (pickedBtn) {
        pickedBtn.addEventListener('click', () => updateProgress(activeOrder.id, {
          status: 'PICKED_UP',
          lat: activeOrder.hotel_lat,
          lng: activeOrder.hotel_lng,
          progress_pct: 40,
          eta_mins: 16
        }));
      }
      document.getElementById('markDeliveredBtn').addEventListener('click', () => completeDelivery(activeOrder.id));
    } else {
      stopSimulation();
      activeSection.innerHTML = '';
    }

    // Available Orders Queue
    const acceptNearestBtn = document.getElementById('acceptNearestBtn');
    acceptNearestBtn.disabled = availableOrders.length === 0 || Boolean(activeOrder);

    const queueEl = document.getElementById('availableOrdersList');
    if (availableOrders.length === 0) {
      queueEl.innerHTML = `
        <div style="text-align:center; padding:2rem 1rem; color:#94a3b8;">
          <p>No pending customer orders right now.</p>
          <p style="font-size:0.82rem; margin-top:0.3rem;">Place an order in the Customer App tab and it will appear here immediately sorted by distance!</p>
        </div>
      `;
    } else {
      queueEl.innerHTML = availableOrders.map((ord) => `
        <div class="queue-item ${ord.is_nearest ? 'is-nearest' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.5rem;">
            <div style="display:flex; align-items:center; gap:0.5rem;">
              <strong>#${ord.order_code} • ${ord.hotel_name}</strong>
              ${ord.is_nearest ? '<span class="nearest-pill">📍 Nearest Order</span>' : ''}
            </div>
            <strong style="color:#34d399;">Est. Payout: ₹${ord.partner_payout}</strong>
          </div>
          <div style="font-size:0.83rem; color:#cbd5e1; margin-bottom:0.6rem;">
            <div>📏 Pickup Distance: <strong>${ord.pickup_distance_km} km</strong> • Trip: ${ord.route_distance_km} km</div>
            <div>🏠 Drop: ${ord.delivery_address}</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-accept-id="${ord.id}" ${activeOrder ? 'disabled' : ''}>
            ${ord.is_nearest ? '⚡ Accept Nearest Order' : 'Accept Order'}
          </button>
        </div>
      `).join('');

      queueEl.querySelectorAll('[data-accept-id]').forEach((btn) => {
        btn.addEventListener('click', () => acceptOrder(Number(btn.dataset.acceptId)));
      });
    }

    // Completed Deliveries + Ratings
    const compEl = document.getElementById('completedOrdersList');
    if (!completedOrders || completedOrders.length === 0) {
      compEl.innerHTML = `<p style="color:#94a3b8; font-size:0.85rem;">No completed deliveries yet.</p>`;
    } else {
      compEl.innerHTML = completedOrders.map((c) => `
        <div style="background:#1e293b; border:1px solid #334155; border-radius:12px; padding:0.85rem; margin-bottom:0.75rem; font-size:0.84rem;">
          <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem;">
            <strong>#${c.order_code} • ${c.hotel_name}</strong>
            <span style="color:#34d399; font-weight:700;">Delivered ✓</span>
          </div>
          <div style="color:#94a3b8; font-size:0.78rem; margin-bottom:0.35rem;">📍 ${c.delivery_address}</div>
          ${c.customer_rating ? `
            <div style="background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.35); border-radius:8px; padding:0.45rem 0.65rem; color:#fde68a;">
              <strong>★ ${c.customer_rating}/5 Rating</strong>
              ${c.rating_tags ? `<span> • ${c.rating_tags}</span>` : ''}
              ${c.rating_comment ? `<div style="font-size:0.78rem; color:#fef3c7; margin-top:0.2rem;">"${c.rating_comment}"</div>` : ''}
            </div>
          ` : '<div style="font-size:0.76rem; color:#64748b;">Awaiting customer rating...</div>'}
        </div>
      `).join('');
    }
  }

  async function acceptNearestOrder() {
    try {
      const res = await apiRequest('/delivery/orders/accept-nearest', { method: 'POST', role: 'delivery' });
      showToast(res.message);
      await loadDashboard();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function acceptOrder(orderId) {
    try {
      const res = await apiRequest(`/delivery/orders/${orderId}/accept`, { method: 'POST', role: 'delivery' });
      showToast(res.message);
      await loadDashboard();
    } catch (err) {
      showToast(err.message);
    }
  }

  async function updateProgress(orderId, payload) {
    try {
      await apiRequest(`/delivery/orders/${orderId}/progress`, {
        method: 'PATCH',
        body: payload,
        role: 'delivery'
      });
      await loadDashboard({ silent: true });
    } catch (err) {
      showToast(err.message);
    }
  }

  async function completeDelivery(orderId) {
    stopSimulation();
    try {
      const res = await apiRequest(`/delivery/orders/${orderId}/progress`, {
        method: 'PATCH',
        body: { status: 'DELIVERED' },
        role: 'delivery'
      });
      showToast(res.message);
      await loadDashboard();
    } catch (err) {
      showToast(err.message);
    }
  }

  function computeInterpolatedCoords(order, nextPct) {
    const t = Math.min(1, Math.max(0, nextPct / 100));
    // Phase 1 (0-40%): Partner -> Hotel; Phase 2 (40-100%): Hotel -> Customer
    const p = dashboardState.partner;
    if (t <= 0.4) {
      const seg = t / 0.4;
      return {
        lat: Number((p.current_lat + (order.hotel_lat - p.current_lat) * seg).toFixed(5)),
        lng: Number((p.current_lng + (order.hotel_lng - p.current_lng) * seg).toFixed(5)),
        status: seg >= 0.9 ? 'PICKED_UP' : 'ACCEPTED'
      };
    }
    const seg = (t - 0.4) / 0.6;
    return {
      lat: Number((order.hotel_lat + (order.drop_lat - order.hotel_lat) * seg).toFixed(5)),
      lng: Number((order.hotel_lng + (order.drop_lng - order.hotel_lng) * seg).toFixed(5)),
      status: 'ON_THE_WAY'
    };
  }

  async function advanceOrderOneStep(order) {
    const nextPct = Math.min(100, (order.progress_pct || 15) + 20);
    if (nextPct >= 100) {
      await completeDelivery(order.id);
      return;
    }
    const coords = computeInterpolatedCoords(order, nextPct);
    const eta = Math.max(2, Math.round((1 - nextPct / 100) * 24));
    await updateProgress(order.id, {
      status: coords.status,
      lat: coords.lat,
      lng: coords.lng,
      progress_pct: nextPct,
      eta_mins: eta
    });
  }

  function toggleAutoSimulation(order) {
    if (simulationInterval) {
      stopSimulation();
      renderDashboard();
      return;
    }

    let pct = order.progress_pct || 15;
    showToast('Live GPS ride simulation started!');
    simulationInterval = setInterval(async () => {
      pct += 15;
      if (pct >= 100) {
        await completeDelivery(order.id);
        return;
      }
      const coords = computeInterpolatedCoords(order, pct);
      const eta = Math.max(1, Math.round((1 - pct / 100) * 20));
      await updateProgress(order.id, {
        status: coords.status,
        lat: coords.lat,
        lng: coords.lng,
        progress_pct: pct,
        eta_mins: eta
      });
    }, 1500);

    renderDashboard();
  }

  function init() {
    document.getElementById('delTabLoginBtn').addEventListener('click', () => setDelAuthMode(false));
    document.getElementById('delTabRegisterBtn').addEventListener('click', () => setDelAuthMode(true));

    document.getElementById('delLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('delAuthError');
      errEl.classList.add('hidden');
      const email = document.getElementById('delEmail').value.trim();
      const password = document.getElementById('delPassword').value;
      try {
        if (isDelRegisterMode) {
          const name = document.getElementById('delName').value.trim();
          const phone = document.getElementById('delPhone').value.trim();
          const vehicle_number = document.getElementById('delVehicle').value.trim();
          const data = await apiRequest('/auth/register', {
            method: 'POST',
            body: { name, email, phone, password, role: 'delivery', vehicle_number },
            role: 'delivery'
          });
          setAuthToken(data.token, 'delivery');
          setLoggedInView(true);
          await loadDashboard();
          startAutoRefresh();
          showToast(`Welcome, ${data.user.name}!`);
        } else {
          await loginPartner(email, password);
        }
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });

    document.getElementById('demoRohanBtn').addEventListener('click', () => {
      loginPartner('rohan.delivery@example.com', 'password123').catch((e) => showToast(e.message));
    });
    document.getElementById('demoArjunBtn').addEventListener('click', () => {
      loginPartner('arjun.delivery@example.com', 'password123').catch((e) => showToast(e.message));
    });

    document.getElementById('delLogoutBtn').addEventListener('click', logoutPartner);
    document.getElementById('refreshDelBtn').addEventListener('click', () => loadDashboard());
    document.getElementById('acceptNearestBtn').addEventListener('click', acceptNearestOrder);

    document.getElementById('toggleOnlineBtn').addEventListener('click', async () => {
      if (!dashboardState) return;
      const nextOnline = !dashboardState.partner.is_online;
      await apiRequest('/delivery/status', {
        method: 'PATCH',
        body: { is_online: nextOnline },
        role: 'delivery'
      });
      await loadDashboard();
    });

    if (getAuthToken('delivery')) {
      setLoggedInView(true);
      loadDashboard();
      startAutoRefresh();
    } else {
      setLoggedInView(false);
    }
  }

  init();
})();
