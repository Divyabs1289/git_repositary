window.CustomerAuth = (() => {
  let currentUser = null;
  let addresses = [];
  let isRegisterMode = false;

  const modalBackdrop = document.getElementById('authModalBackdrop');
  const authForm = document.getElementById('authForm');
  const authErrorMsg = document.getElementById('authErrorMsg');
  const navAuthBtn = document.getElementById('navAuthBtn');

  function showToast(msg) {
    const toast = document.getElementById('toastEl');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
  }

  function updateNavAuthUI() {
    if (currentUser) {
      navAuthBtn.textContent = `👤 ${currentUser.name.split(' ')[0]} (Logout)`;
      navAuthBtn.classList.remove('btn-dark');
      navAuthBtn.classList.add('btn-outline');
    } else {
      navAuthBtn.textContent = 'Login';
      navAuthBtn.classList.add('btn-dark');
      navAuthBtn.classList.remove('btn-outline');
    }
  }

  function openModal() {
    authErrorMsg.classList.add('hidden');
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
  }

  function setMode(register) {
    isRegisterMode = register;
    document.getElementById('registerNameGroup').classList.toggle('hidden', !register);
    document.getElementById('registerPhoneGroup').classList.toggle('hidden', !register);
    document.getElementById('tabLoginBtn').classList.toggle('active', !register);
    document.getElementById('tabRegisterBtn').classList.toggle('active', register);
    document.getElementById('authModalTitle').textContent = register ? 'Create Customer Account ✨' : 'Welcome Back 👋';
    document.getElementById('authSubmitBtn').textContent = register ? 'Create Account' : 'Login to FoodExpress';
    authErrorMsg.classList.add('hidden');
  }

  async function restoreSession() {
    const token = getAuthToken('customer');
    if (!token) {
      updateNavAuthUI();
      return;
    }
    try {
      const data = await apiRequest('/auth/me', { role: 'customer' });
      if (data.user && data.user.role === 'customer') {
        currentUser = data.user;
        addresses = data.addresses || [];
      } else {
        setAuthToken(null, 'customer');
      }
    } catch {
      setAuthToken(null, 'customer');
    }
    updateNavAuthUI();
  }

  async function loginWithCredentials(email, password) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password, role: 'customer' },
      role: 'customer'
    });
    setAuthToken(data.token, 'customer');
    await restoreSession();
    closeModal();
    showToast(`Welcome back, ${data.user.name}!`);
    window.dispatchEvent(new CustomEvent('fe:auth-changed'));
  }

  async function logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST', role: 'customer' });
    } catch {
      // Ignore logout network errors
    }
    setAuthToken(null, 'customer');
    currentUser = null;
    addresses = [];
    updateNavAuthUI();
    showToast('Logged out successfully.');
    window.dispatchEvent(new CustomEvent('fe:auth-changed'));
  }

  async function addAddress(payload) {
    const data = await apiRequest('/auth/addresses', {
      method: 'POST',
      body: payload,
      role: 'customer'
    });
    addresses.unshift(data.address);
    return data.address;
  }

  function init() {
    document.getElementById('closeAuthModalBtn').addEventListener('click', closeModal);
    document.getElementById('tabLoginBtn').addEventListener('click', () => setMode(false));
    document.getElementById('tabRegisterBtn').addEventListener('click', () => setMode(true));

    navAuthBtn.addEventListener('click', () => {
      if (currentUser) {
        logout();
      } else {
        openModal();
      }
    });

    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      authErrorMsg.classList.add('hidden');
      const email = document.getElementById('authEmail').value.trim();
      const password = document.getElementById('authPassword').value;

      try {
        if (isRegisterMode) {
          const name = document.getElementById('authName').value.trim();
          const phone = document.getElementById('authPhone').value.trim();
          const data = await apiRequest('/auth/register', {
            method: 'POST',
            body: { name, email, phone, password, role: 'customer' },
            role: 'customer'
          });
          setAuthToken(data.token, 'customer');
          await restoreSession();
          closeModal();
          showToast(`Account created! Welcome, ${data.user.name}`);
          window.dispatchEvent(new CustomEvent('fe:auth-changed'));
        } else {
          await loginWithCredentials(email, password);
        }
      } catch (err) {
        authErrorMsg.textContent = err.message;
        authErrorMsg.classList.remove('hidden');
      }
    });

    document.getElementById('demoCustomerLoginBtn').addEventListener('click', async () => {
      try {
        await loginWithCredentials('aarav@example.com', 'password123');
      } catch (err) {
        authErrorMsg.textContent = err.message;
        authErrorMsg.classList.remove('hidden');
      }
    });
  }

  return {
    init,
    restoreSession,
    openModal,
    addAddress,
    showToast,
    getUser: () => currentUser,
    getAddresses: () => addresses
  };
})();
