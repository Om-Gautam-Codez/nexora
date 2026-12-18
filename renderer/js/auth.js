/* Global error guards (login page) */
window.addEventListener('error', function (e) {
  console.error('[NEXORA auth UI error]', e.error || e.message);
});
window.addEventListener('unhandledrejection', function (e) {
  console.error('[NEXORA auth unhandled promise]', e.reason);
});
(function () {
  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const panelLogin = document.getElementById('panel-login');
  const panelSignup = document.getElementById('panel-signup');

  const loginForm = document.getElementById('login-form');
  const loginError = document.getElementById('login-error');
  const loginSubmit = document.getElementById('login-submit');
  const loginAutofillNote = document.getElementById('login-autofill-note');
  const loginNameInput = document.getElementById('login-name');
  const loginPasswordInput = document.getElementById('login-password');
  const loginRemember = document.getElementById('login-remember');

  const signupForm = document.getElementById('signup-form');
  const signupError = document.getElementById('signup-error');
  const signupSubmit = document.getElementById('signup-submit');
  const signupPassword = document.getElementById('signup-password');
  const signupRemember = document.getElementById('signup-remember');
  const passwordRulesEl = document.getElementById('password-rules');

  let savedCredentials = [];

  const ruleTests = {
    length: (v) => v.length >= 8,
    upper: (v) => /[A-Z]/.test(v),
    lower: (v) => /[a-z]/.test(v),
    number: (v) => /[0-9]/.test(v),
    special: (v) => /[!@#$%^&*()_\-+=\[\]{};':"\\|,.<>\/?~`]/.test(v)
  };

  function escapeAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function switchTab(target) {
    if (target === 'signup') {
      tabSignup.classList.add('active');
      tabLogin.classList.remove('active');
      panelSignup.classList.add('active');
      panelLogin.classList.remove('active');
    } else {
      tabLogin.classList.add('active');
      tabSignup.classList.remove('active');
      panelLogin.classList.add('active');
      panelSignup.classList.remove('active');
    }
  }

  tabLogin.addEventListener('click', () => switchTab('login'));
  tabSignup.addEventListener('click', () => switchTab('signup'));

  function updatePasswordRules() {
    const value = signupPassword.value || '';
    passwordRulesEl.querySelectorAll('li').forEach((li) => {
      const key = li.getAttribute('data-rule');
      const fn = ruleTests[key];
      if (fn && fn(value)) li.classList.add('pass');
      else li.classList.remove('pass');
    });
  }

  signupPassword.addEventListener('input', updatePasswordRules);

  function showError(el, msg) {
    el.textContent = msg;
    el.classList.add('show');
  }

  function clearError(el) {
    el.textContent = '';
    el.classList.remove('show');
  }

  function showAutofillNote(msg) {
    if (!loginAutofillNote) return;
    loginAutofillNote.textContent = msg;
    loginAutofillNote.classList.add('show');
  }

  function setupEyeToggles() {
    document.querySelectorAll('.eye-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const target = document.getElementById(targetId);
        if (!target) return;
        const isHidden = target.type === 'password';
        target.type = isHidden ? 'text' : 'password';
        btn.innerHTML = isHidden ? '&#128584;' : '&#128065;';
        btn.title = isHidden ? 'Hide password' : 'Show password';
      });
    });
  }

  async function initSavedCredentials() {
    if (!window.nexora || !window.nexora.credentials) return;
    try {
      const res = await window.nexora.credentials.list();
      if (!res || !res.success) return;

      savedCredentials = res.items || [];

      const datalist = document.getElementById('saved-names');
      if (datalist) {
        datalist.innerHTML = savedCredentials
          .map((c) => '<option value="' + escapeAttr(c.name) + '"></option>')
          .join('');
      }

      if (savedCredentials.length > 0) {
        const recent = savedCredentials[0];
        if (loginNameInput && loginPasswordInput && !loginNameInput.value && !loginPasswordInput.value) {
          loginNameInput.value = recent.name;
          loginPasswordInput.value = recent.password;
          showAutofillNote('Autofilled saved password for ' + recent.name);
        }
      }

      if (loginNameInput) {
        loginNameInput.addEventListener('change', () => {
          const typed = loginNameInput.value.trim().toLowerCase();
          if (!typed) return;
          const match = savedCredentials.find((c) => c.name.toLowerCase() === typed);
          if (match && loginPasswordInput) {
            loginPasswordInput.value = match.password;
            showAutofillNote('Autofilled saved password for ' + match.name);
          }
        });
      }
    } catch (err) {
      console.error('initSavedCredentials failed:', err);
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(loginError);

    const name = loginNameInput.value;
    const password = loginPasswordInput.value;

    if (!name.trim() || !password) {
      showError(loginError, 'Name and password are required.');
      return;
    }

    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Logging in...';

    try {
      const res = await window.nexora.auth.login({ name, password });
      if (!res.success) {
        showError(loginError, res.error || 'Login failed.');
        return;
      }

      try {
        if (window.nexora.credentials) {
          if (loginRemember && loginRemember.checked) {
            await window.nexora.credentials.save({ name, password });
          } else {
            await window.nexora.credentials.delete(name);
          }
        }
      } catch (credErr) {
        console.warn('credential save/delete failed:', credErr);
      }

      window.location.replace('index.html');
    } catch (err) {
      showError(loginError, 'Unexpected error. Please try again.');
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = 'Log In';
    }
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError(signupError);

    const payload = {
      name: document.getElementById('signup-name').value,
      phone: document.getElementById('signup-phone').value,
      email: document.getElementById('signup-email').value,
      password: signupPassword.value,
      recoveryPhrase: document.getElementById('signup-recovery').value
    };

    signupSubmit.disabled = true;
    signupSubmit.textContent = 'Creating account...';

    try {
      const res = await window.nexora.auth.signup(payload);
      if (!res.success) {
        let message = res.error || 'Sign up failed.';
        if (res.fieldErrors) {
          const extra = Object.values(res.fieldErrors).join(' ');
          if (extra) message = message + ' ' + extra;
        }
        showError(signupError, message);
        return;
      }

      try {
        if (window.nexora.credentials && signupRemember && signupRemember.checked) {
          await window.nexora.credentials.save({ name: payload.name, password: payload.password });
        }
      } catch (credErr) {
        console.warn('credential save failed:', credErr);
      }

      window.location.replace('index.html');
    } catch (err) {
      showError(signupError, 'Unexpected error. Please try again.');
    } finally {
      signupSubmit.disabled = false;
      signupSubmit.textContent = 'Create Account';
    }
  });

  (async function init() {
    setupEyeToggles();
    await initSavedCredentials();

    try {
      const res = await window.nexora.auth.getSession();
      if (res && res.user) window.location.replace('index.html');
    } catch (e) {
      // ignore
    }
  })();
})();

