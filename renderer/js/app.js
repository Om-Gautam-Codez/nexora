/* Global error guards */
window.addEventListener('error', function (e) {
  console.error('[NEXORA UI error]', e.error || e.message);
  try {
    var t = document.getElementById('toast');
    if (t) {
      t.textContent = 'Something went wrong. Check console.';
      t.classList.add('show');
      setTimeout(function () { t.classList.remove('show'); }, 2800);
    }
  } catch (_) {}
});
window.addEventListener('unhandledrejection', function (e) {
  console.error('[NEXORA UI unhandled promise]', e.reason);
});
(function () {
  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const themeIcon = document.getElementById('theme-icon');

  const notificationBtn = document.getElementById('notification-btn');
  const profileBtn = document.getElementById('profile-btn');
  const profileDropdown = document.getElementById('profile-dropdown');
  const profileNameEl = document.getElementById('profile-name');
  const profileEmailEl = document.getElementById('profile-email');
  const dropdownLogout = document.getElementById('dropdown-logout');

  const logoutModal = document.getElementById('logout-modal');
  const logoutStayBtn = document.getElementById('logout-stay-btn');
  const logoutConfirmBtn = document.getElementById('logout-confirm-btn');

  const navHome = document.getElementById('nav-home');
  const navSettings = document.getElementById('nav-settings');
  const navSearch = document.getElementById('nav-search');

  const views = {
    home: document.getElementById('view-home'),
    search: document.getElementById('view-search'),
    settings: document.getElementById('view-settings')
  };

  const breadcrumbStrip = document.getElementById('breadcrumb-strip');
  const toastEl = document.getElementById('toast');

  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  /* ---------------- BREADCRUMB ---------------- */
  window.setBreadcrumb = function (segments) {
    if (!breadcrumbStrip) return;
    if (!Array.isArray(segments) || segments.length === 0) {
      breadcrumbStrip.innerHTML = '';
      return;
    }
    const html = segments.map((seg, i) => {
      const label = String(seg.label || '');
      const sep = i > 0 ? '<span class="crumb-sep">/</span>' : '';
      if (typeof seg.onClick === 'function') {
        return sep + '<span class="crumb-clickable" data-crumb-index="' + i + '">' + label + '</span>';
      }
      return sep + '<span>' + label + '</span>';
    }).join('');
    breadcrumbStrip.innerHTML = html;

    breadcrumbStrip.querySelectorAll('[data-crumb-index]').forEach((el) => {
      const idx = parseInt(el.getAttribute('data-crumb-index'), 10);
      const seg = segments[idx];
      if (seg && typeof seg.onClick === 'function') {
        el.addEventListener('click', seg.onClick);
      }
    });
  };

  /* ---------------- THEME ---------------- */
  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', value);
    themeIcon.innerHTML = value === 'dark' ? '&#9790;' : '&#9728;';
    localStorage.setItem('nexora_theme', value);
  }

  function initTheme() {
    const saved = localStorage.getItem('nexora_theme');
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  }

  themeToggle.addEventListener('click', () => {
    const current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  initTheme();

  /* ---------------- PROFILE DROPDOWN ---------------- */
  function closeProfileDropdown() {
    profileDropdown.classList.remove('open');
  }

  profileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    profileDropdown.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!profileDropdown.contains(e.target) && e.target !== profileBtn) {
      closeProfileDropdown();
    }
  });

  notificationBtn.addEventListener('click', () => {
    showToast('Notifications will be available in a future update.');
  });

  function openLogoutModal() {
    closeProfileDropdown();
    logoutModal.classList.add('open');
  }

  function closeLogoutModal() {
    logoutModal.classList.remove('open');
  }

  dropdownLogout.addEventListener('click', openLogoutModal);

  logoutStayBtn.addEventListener('click', () => closeLogoutModal());

  logoutModal.addEventListener('click', (e) => {
    if (e.target === logoutModal) closeLogoutModal();
  });

  logoutConfirmBtn.addEventListener('click', async () => {
    logoutConfirmBtn.disabled = true;
    logoutConfirmBtn.textContent = 'Logging out...';
    try {
      await window.nexora.auth.logout();
    } catch (e) {
      // ignore
    }
    window.location.replace('login.html');
  });

  /* ---------------- BOTTOM NAVIGATION ---------------- */
  const navButtons = { home: navHome, search: navSearch, settings: navSettings };
  const labels = { home: 'Home', search: 'Search', settings: 'Settings' };

  function switchView(name) {
    if (!views[name]) return;

    Object.keys(views).forEach((key) => {
      views[key].classList.toggle('active', key === name);
    });

    Object.keys(navButtons).forEach((key) => {
      if (navButtons[key]) navButtons[key].classList.toggle('active', key === name);
    });

    if (name !== 'search') {
      window.setBreadcrumb([{ label: 'NEXORA' }, { label: labels[name] || name }]);
    }
  }

  window.switchView = switchView;

  navHome.addEventListener('click', () => switchView('home'));
  navSettings.addEventListener('click', () => switchView('settings'));

  /* ---------------- SESSION CHECK ---------------- */
  (async function initSession() {
    try {
      const res = await window.nexora.auth.getSession();
      if (!res || !res.user) {
        window.location.replace('login.html');
        return;
      }

      const user = res.user;
      profileNameEl.textContent = user.name;
      profileEmailEl.textContent = user.email || '';

      switchView('home');
    } catch (err) {
      window.location.replace('login.html');
    }
  })();
})();

