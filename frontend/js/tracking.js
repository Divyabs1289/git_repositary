window.OrderTracking = (() => {
  let pollTimer = null;
  let activeOrdersSnapshot = [];
  const ratingDrafts = {}; // { [orderId]: { stars: 5, tags: Set, comment: '' } }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(async () => {
      const ordersView = document.getElementById('ordersView');
      if (ordersView.classList.contains('hidden')) {
        stopPolling();
        return;
      }
      const hasActive = activeOrdersSnapshot.some((o) => o.tracking_active && o.status !== 'DELIVERED');
      if (!hasActive) {
        stopPolling();
        return;
      }
      await loadAndRenderOrders({ silent: true });
    }, 2000);
  }

  function projectToMap(lat, lng, bounds) {
    const padX = 70;
    const padY = 44;
    const width = 540 - padX * 2;
    const height = 220 - padY * 2;

    const minLat = Math.min(bounds.minLat, lat) - 0.004;
    const maxLat = Math.max(bounds.maxLat, lat) + 0.004;
    const minLng = Math.min(bounds.minLng, lng) - 0.004;
    const maxLng = Math.max(bounds.maxLng, lng) + 0.004;

    const xRatio = (lng - minLng) / (maxLng - minLng || 0.01);
    const yRatio = (maxLat - lat) / (maxLat - minLat || 0.01);

    return {
      x: Math.round(padX + xRatio * width),
      y: Math.round(padY + yRatio * height)
    };
  }

  function renderLiveMapSvg(order) {
    const hLat = order.hotel_lat || 12.9719;
    const hLng = order.hotel_lng || 77.6412;
    const cLat = order.drop_lat || 12.9784;
    const cLng = order.drop_lng || 77.6408;
    const dLat = order.delivery_lat ?? hLat;
    const dLng = order.delivery_lng ?? hLng;

    const bounds = {
      minLat: Math.min(hLat, cLat, dLat),
      maxLat: Math.max(hLat, cLat, dLat),
      minLng: Math.min(hLng, cLng, dLng),
      maxLng: Math.max(hLng, cLng, dLng)
    };

    const hotelPt = projectToMap(hLat, hLng, bounds);
    const custPt = projectToMap(cLat, cLng, bounds);
    const riderPt = order.delivery_lat != null
      ? projectToMap(dLat, dLng, bounds)
      : hotelPt;

    return `
      <svg class="live-map-canvas" viewBox="0 0 540 220" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="cityGrid-${order.id}" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#334155" stroke-width="0.7"/>
          </pattern>
        </defs>
        <rect width="540" height="220" fill="#0f172a"/>
        <rect width="540" height="220" fill="url(#cityGrid-${order.id})"/>

        <!-- City avenues -->
        <line x1="0" y1="75" x2="540" y2="95" stroke="#1e293b" stroke-width="10"/>
        <line x1="160" y1="0" x2="210" y2="220" stroke="#1e293b" stroke-width="8"/>
        <line x1="360" y1="0" x2="340" y2="220" stroke="#1e293b" stroke-width="8"/>

        <!-- Full route dashed -->
        <line x1="${hotelPt.x}" y1="${hotelPt.y}" x2="${custPt.x}" y2="${custPt.y}" stroke="#64748b" stroke-width="4" stroke-dasharray="8 6" stroke-linecap="round"/>

        <!-- Completed route -->
        ${order.delivery_partner_id ? `<line x1="${hotelPt.x}" y1="${hotelPt.y}" x2="${riderPt.x}" y2="${riderPt.y}" stroke="#10b981" stroke-width="4" stroke-linecap="round"/>` : ''}

        <!-- Hotel Pin -->
        <g transform="translate(${hotelPt.x}, ${hotelPt.y})">
          <circle r="16" fill="#ff4d2e" opacity="0.22"/>
          <circle r="11" fill="#ff4d2e" stroke="#ffffff" stroke-width="2"/>
          <text y="4" text-anchor="middle" font-size="11">🏨</text>
          <text y="26" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="700">Hotel</text>
        </g>

        <!-- Customer Pin -->
        <g transform="translate(${custPt.x}, ${custPt.y})">
          <circle r="16" fill="#10b981" opacity="0.22"/>
          <circle r="11" fill="#10b981" stroke="#ffffff" stroke-width="2"/>
          <text y="4" text-anchor="middle" font-size="11">🏠</text>
          <text y="26" text-anchor="middle" fill="#6ee7b7" font-size="10" font-weight="700">${escapeHtml(order.address_label || 'Drop')}</text>
        </g>

        <!-- Live Delivery Boy Marker (Visible ONLY when assigned & NOT delivered) -->
        ${order.delivery_partner_id && order.delivery_lat != null ? `
          <g transform="translate(${riderPt.x}, ${riderPt.y})">
            <circle r="22" fill="#f59e0b" opacity="0.28">
              <animate attributeName="r" values="16;26;16" dur="1.8s" repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0.35;0.08;0.35" dur="1.8s" repeatCount="indefinite"/>
            </circle>
            <circle r="13" fill="#f59e0b" stroke="#0f172a" stroke-width="2.5"/>
            <text y="4" text-anchor="middle" font-size="13">🛵</text>
          </g>
        ` : ''}
      </svg>
    `;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function renderOrderCard(order) {
    const isLiveTrackingVisible = Boolean(order.tracking_active) && order.status !== 'DELIVERED';
    const steps = ['PENDING', 'ACCEPTED', 'PICKED_UP', 'ON_THE_WAY'];
    const currentStepIdx = steps.indexOf(order.status);

    if (!ratingDrafts[order.id]) {
      ratingDrafts[order.id] = { stars: 5, tags: new Set(['⚡ Fast Delivery']), comment: '' };
    }
    const draft = ratingDrafts[order.id];

    const itemsSummary = (order.items || [])
      .map((i) => `${i.quantity}× ${escapeHtml(i.item_name)}`)
      .join(', ');

    let trackingHtml = '';
    if (isLiveTrackingVisible) {
      trackingHtml = `
        <div class="tracking-box" id="tracking-panel-${order.id}">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.75rem;">
            <div>
              <strong style="color:#34d399;">📡 Live Delivery Location Tracking</strong>
              <p style="font-size:0.8rem; color:#94a3b8;">
                ${order.delivery_partner_id
                  ? `ETA: ~${order.eta_mins} mins • Progress: ${order.progress_pct}%`
                  : 'Waiting for nearest delivery partner to accept...'}
              </p>
            </div>
            ${order.delivery_lat != null ? `
              <span style="font-size:0.75rem; background:rgba(255,255,255,0.1); padding:0.28rem 0.65rem; border-radius:999px; color:#fde68a;">
                GPS: ${Number(order.delivery_lat).toFixed(4)}, ${Number(order.delivery_lng).toFixed(4)}
              </span>
            ` : ''}
          </div>

          <div class="tracking-steps">
            <div class="track-step ${currentStepIdx >= 0 ? 'active' : ''}">1. Placed</div>
            <div class="track-step ${currentStepIdx >= 1 ? 'active' : ''}">2. Accepted</div>
            <div class="track-step ${currentStepIdx >= 2 ? 'active' : ''}">3. Picked Up</div>
            <div class="track-step ${currentStepIdx >= 3 ? 'active' : ''}">4. On the Way</div>
          </div>

          ${renderLiveMapSvg(order)}

          ${order.partner_name ? `
            <div class="partner-strip">
              <div>
                <div style="font-weight:700; font-size:0.92rem;">🛵 ${escapeHtml(order.partner_name)} (★ ${order.partner_rating})</div>
                <div style="font-size:0.78rem; color:#cbd5e1;">${escapeHtml(order.vehicle_type)} • ${escapeHtml(order.vehicle_number)}</div>
              </div>
              <div style="font-size:0.82rem; color:#6ee7b7; font-weight:700;">📞 ${escapeHtml(order.partner_phone)}</div>
            </div>
          ` : `
            <div class="partner-strip">
              <div style="font-size:0.84rem; color:#cbd5e1;">⏳ Searching for the nearest delivery partner... Open <strong>Delivery Boy Portal</strong> to accept & simulate live GPS!</div>
            </div>
          `}
        </div>
      `;
    } else {
      // Delivery completed: live tracking map & coordinates have disappeared!
      trackingHtml = `
        <div style="background:var(--success-bg); border:1px solid #a7f3d0; border-radius:12px; padding:0.85rem 1rem; margin:0.85rem 0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
          <div>
            <strong style="color:#065f46;">✅ Order Delivered Successfully!</strong>
            <p style="font-size:0.8rem; color:#047857;">Live delivery boy location tracking has automatically disappeared for privacy.</p>
          </div>
          ${order.partner_name ? `<span style="font-size:0.82rem; font-weight:700; color:#065f46;">Delivered by ${escapeHtml(order.partner_name)}</span>` : ''}
        </div>
      `;
    }

    // Delivery boy rating block when DELIVERED
    let ratingHtml = '';
    if (order.status === 'DELIVERED' && order.delivery_partner_id) {
      if (order.user_given_rating) {
        ratingHtml = `
          <div class="rating-box" style="background:#f0fdf4; border-color:#bbf7d0;">
            <strong style="color:#166534;">★ You rated ${escapeHtml(order.partner_name)}: ${order.user_given_rating}/5 Stars</strong>
            ${order.user_rating_tags ? `<p style="font-size:0.8rem; color:#15803d; margin-top:0.25rem;">Tags: ${escapeHtml(order.user_rating_tags)}</p>` : ''}
            ${order.user_rating_comment ? `<p style="font-size:0.82rem; color:var(--text-muted); margin-top:0.2rem;">"${escapeHtml(order.user_rating_comment)}"</p>` : ''}
          </div>
        `;
      } else {
        const tagOptions = ['⚡ Fast Delivery', '😊 Polite Behavior', '🔥 Hot & Fresh', '📦 Careful Handling'];
        ratingHtml = `
          <div class="rating-box" data-rating-order="${order.id}">
            <h4 style="font-weight:800; font-size:0.95rem;">⭐ Rate Delivery Partner (${escapeHtml(order.partner_name)})</h4>
            <p style="font-size:0.8rem; color:var(--text-muted);">Share your delivery experience to reward great service</p>
            <div class="star-row">
              ${[1, 2, 3, 4, 5].map((n) => `
                <button type="button" class="star-btn ${draft.stars >= n ? 'active' : ''}" data-star-order="${order.id}" data-star-val="${n}">★</button>
              `).join('')}
            </div>
            <div class="chips" style="margin-bottom:0.65rem;">
              ${tagOptions.map((t) => `
                <button type="button" class="chip ${draft.tags.has(t) ? 'active' : ''}" data-tag-order="${order.id}" data-tag-val="${escapeHtml(t)}">${t}</button>
              `).join('')}
            </div>
            <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
              <input type="text" placeholder="Optional feedback for delivery partner..." value="${escapeHtml(draft.comment)}" data-comment-order="${order.id}" style="flex:1; min-width:200px; padding:0.5rem 0.75rem; border:1.5px solid var(--border); border-radius:10px; font-size:0.85rem;" />
              <button type="button" class="btn btn-primary btn-sm" data-submit-rating="${order.id}">Submit Rating</button>
            </div>
          </div>
        `;
      }
    }

    return `
      <article class="order-card">
        <div class="order-header">
          <div>
            <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap;">
              <h3 style="font-weight:800;">${escapeHtml(order.hotel_name)}</h3>
              <span style="font-size:0.8rem; color:var(--text-muted); font-weight:700;">#${escapeHtml(order.order_code)}</span>
            </div>
            <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0.2rem;">${itemsSummary}</p>
            <p style="font-size:0.78rem; color:var(--text-light); margin-top:0.2rem;">
              📍 ${escapeHtml(order.delivery_address)} • 🕒 ${escapeHtml(order.delivery_time_option)}${order.scheduled_slot ? ' (' + escapeHtml(order.scheduled_slot) + ')' : ''} • 💳 ${escapeHtml(order.payment_method)}
            </p>
          </div>
          <div style="text-align:right;">
            <span class="status-pill status-${order.status}">${order.status.replace(/_/g, ' ')}</span>
            <div style="font-size:1.1rem; font-weight:800; margin-top:0.4rem;">Final Paid: ₹${Number(order.total_amount).toFixed(2)}</div>
            ${Number(order.discount_amount) > 0 ? `<div style="font-size:0.76rem; color:var(--success); font-weight:800;">🎉 Saved ₹${Number(order.discount_amount).toFixed(2)} (${order.payment_discount_pct || 0}% Payment Discount)</div>` : ''}
            ${order.savings_vs_zomato > 0 ? `<div style="font-size:0.73rem; color:var(--text-muted); font-weight:600;">+ ₹${order.savings_vs_zomato} cheaper vs Zomato</div>` : ''}
          </div>
        </div>

        ${trackingHtml}
        ${ratingHtml}
      </article>
    `;
  }

  function bindRatingListeners() {
    document.querySelectorAll('[data-star-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const orderId = Number(btn.dataset.starOrder);
        const val = Number(btn.dataset.starVal);
        ratingDrafts[orderId].stars = val;
        renderOrders(activeOrdersSnapshot);
      });
    });

    document.querySelectorAll('[data-tag-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const orderId = Number(btn.dataset.tagOrder);
        const tag = btn.dataset.tagVal;
        const set = ratingDrafts[orderId].tags;
        if (set.has(tag)) set.delete(tag);
        else set.add(tag);
        renderOrders(activeOrdersSnapshot);
      });
    });

    document.querySelectorAll('[data-comment-order]').forEach((input) => {
      input.addEventListener('input', () => {
        const orderId = Number(input.dataset.commentOrder);
        ratingDrafts[orderId].comment = input.value;
      });
    });

    document.querySelectorAll('[data-submit-rating]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const orderId = Number(btn.dataset.submitRating);
        const draft = ratingDrafts[orderId];
        try {
          btn.disabled = true;
          btn.textContent = 'Submitting...';
          await apiRequest(`/orders/${orderId}/rate`, {
            method: 'POST',
            body: {
              rating: draft.stars,
              tags: Array.from(draft.tags),
              comment: draft.comment
            },
            role: 'customer'
          });
          CustomerAuth.showToast('Thank you! Your delivery rating has been saved.');
          await loadAndRenderOrders();
        } catch (err) {
          CustomerAuth.showToast(err.message);
          btn.disabled = false;
          btn.textContent = 'Submit Rating';
        }
      });
    });
  }

  function renderOrders(orders) {
    const listEl = document.getElementById('ordersList');
    if (!orders || orders.length === 0) {
      listEl.innerHTML = `
        <div class="order-card" style="text-align:center; padding:2.5rem 1rem;">
          <h3>No orders placed yet 🍽️</h3>
          <p style="color:var(--text-muted); margin-top:0.4rem;">Browse hotels, compare prices, and place your first order!</p>
        </div>
      `;
      return;
    }

    // Preserve active comment input focus if polling while typing
    const activeInput = document.activeElement;
    const activeCommentOrder = activeInput && activeInput.dataset ? activeInput.dataset.commentOrder : null;

    listEl.innerHTML = orders.map(renderOrderCard).join('');
    bindRatingListeners();

    if (activeCommentOrder) {
      const nextInput = document.querySelector(`[data-comment-order="${activeCommentOrder}"]`);
      if (nextInput) {
        nextInput.focus();
        nextInput.selectionStart = nextInput.selectionEnd = nextInput.value.length;
      }
    }
  }

  async function loadAndRenderOrders({ silent = false } = {}) {
    const user = CustomerAuth.getUser();
    if (!user) {
      document.getElementById('ordersList').innerHTML = `
        <div class="order-card" style="text-align:center; padding:2.5rem 1rem;">
          <h3>Please login to view & track your orders 🔐</h3>
          <button class="btn btn-primary" style="margin-top:1rem;" onclick="CustomerAuth.openModal()">Login Now</button>
        </div>
      `;
      return;
    }

    try {
      const data = await apiRequest('/orders', { role: 'customer' });
      activeOrdersSnapshot = data.orders || [];
      renderOrders(activeOrdersSnapshot);

      const hasActive = activeOrdersSnapshot.some((o) => o.tracking_active && o.status !== 'DELIVERED');
      if (hasActive && !pollTimer) {
        startPolling();
      } else if (!hasActive) {
        stopPolling();
      }
    } catch (err) {
      if (!silent) CustomerAuth.showToast(err.message);
    }
  }

  return {
    loadAndRenderOrders,
    stopPolling
  };
})();
