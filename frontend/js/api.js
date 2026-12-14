const API_BASE = '/api';

function getTokenKey(role = 'customer') {
  return role === 'delivery' ? 'fe_delivery_token' : 'fe_customer_token';
}

function getAuthToken(role = 'customer') {
  return localStorage.getItem(getTokenKey(role));
}

function setAuthToken(token, role = 'customer') {
  if (token) {
    localStorage.setItem(getTokenKey(role), token);
  } else {
    localStorage.removeItem(getTokenKey(role));
  }
}

async function apiRequest(endpoint, { method = 'GET', body = null, role = 'customer' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getAuthToken(role);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}
