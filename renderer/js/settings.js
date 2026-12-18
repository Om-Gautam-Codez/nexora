(function () {
  const sidebar = document.getElementById('settings-sidebar');
  const panels = {
    profile: document.getElementById('settings-panel-profile'),
    password: document.getElementById('settings-panel-password'),
    downloads: document.getElementById('settings-panel-downloads'),
    uploads: document.getElementById('settings-panel-uploads'),
    purchases: document.getElementById('settings-panel-purchases'),
    archive: document.getElementById('settings-panel-archive'),
    signout: document.getElementById('settings-panel-signout')
  };

  const navButtons = sidebar ? Array.from(sidebar.querySelectorAll('[data-settings-panel]')) : [];
  let activePanel = 'profile';

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(b) / Math.log(1024)), units.length - 1);
    return (b / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1) + ' ' + units[i];
  }

  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function formatDateTime(dateStr, timeStr) {
    if (!dateStr) return '-';
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return dateStr;
    const y = parts[0], m = parts[1], d = parts[2];
    const month = MONTHS[parseInt(m, 10) - 1] || m;
    const time = timeStr ? String(timeStr).slice(0, 5) : '';
    return d + ' ' + month + ' ' + y + (time ? ', ' + time : '');
  }

  function formatIsoDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  async function loadProfile() {
    try {
      const res = await window.nexora.settings.getProfile();
      if (!res || !res.success) return;
      const u = res.user || {};
      setText('profile-detail-name', u.name || '-');
      setText('profile-detail-email', u.email || '-');
      setText('profile-detail-phone', '+91 ' + (u.phone || '-'));
    } catch (err) {
      console.error('loadProfile failed:', err);
    }
  }

  async function loadDownloads() {
    const container = document.getElementById('downloads-list');
    if (!container) return;
    try {
      const res = await window.nexora.files.listDownloads();
      if (!res || !res.success) {
        container.innerHTML = '<div class="file-lab-empty">Failed to load downloads.</div>';
        return;
      }
      const items = res.items || [];
      if (items.length === 0) {
        container.innerHTML = '<div class="file-lab-empty">No downloads yet. Download any file or folder to see it here.</div>';
        return;
      }
      const rows = items.map(function (it, i) {
        const num = String(i + 1).padStart(2, '0');
        return (
          '<tr>' +
            '<td>' + num + '</td>' +
            '<td class="file-name-cell" title="' + escapeHtml(it.item_name || '') + '">' + escapeHtml(it.item_name || '') + '</td>' +
            '<td>' + escapeHtml(it.category || '') + '</td>' +
            '<td>' + formatBytes(it.size_bytes) + '</td>' +
            '<td>' + formatDateTime(it.download_date, it.download_time) + '</td>' +
          '</tr>'
        );
      }).join('');
      container.innerHTML =
        '<div class="files-table-wrap">' +
          '<table class="files-table">' +
            '<thead><tr><th>#</th><th>Name</th><th>Category</th><th>Size</th><th>Date &amp; Time</th></tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
          '</table>' +
        '</div>';
    } catch (err) {
      console.error('loadDownloads failed:', err);
      container.innerHTML = '<div class="file-lab-empty">Failed to load downloads.</div>';
    }
  }

  function ensureSubscriptionStatusCard() {
    const panel = document.getElementById('settings-panel-purchases');
    if (!panel) return null;
    let card = document.getElementById('subscription-status-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'subscription-status-card';
      card.className = 'placeholder-card';
      card.style.marginBottom = '18px';
      panel.insertBefore(card, panel.firstChild);
    }
    return card;
  }

  function renderSubscriptionStatus(card, status) {
    if (!card) return;
    const isPremium = !!(status && status.isPremium);
    const active = status && status.active;

    if (isPremium && active) {
      card.innerHTML =
        '<div class="subscription-status-row">' +
          '<div>' +
            '<div class="placeholder-title">Subscription Status</div>' +
            '<div class="subscription-status-text premium-active">&#9733; Premium Active &mdash; ' +
              escapeHtml(active.plan_name || 'Premium') +
              ' (until ' + escapeHtml(formatIsoDate(active.expires_at)) + ')' +
            '</div>' +
          '</div>' +
          '<button type="button" id="subscription-cancel-btn" class="btn btn-secondary">Cancel Subscription</button>' +
        '</div>';

      const cancelBtn = document.getElementById('subscription-cancel-btn');
      if (cancelBtn) {
        cancelBtn.addEventListener('click', async function () {
          if (!confirm('Cancel active subscription? Premium Search will be locked again.')) return;
          cancelBtn.disabled = true;
          try {
            const res = await window.nexora.subscription.cancel();
            if (res && res.success) {
              showToast('Subscription cancelled');
              await loadPurchases();
            } else {
              showToast((res && res.error) || 'Cancel failed');
            }
          } catch (err) {
            showToast('Cancel failed');
          } finally {
            cancelBtn.disabled = false;
          }
        });
      }
    } else {
      card.innerHTML =
        '<div class="placeholder-title">Subscription Status</div>' +
        '<div class="subscription-status-text">Free Plan &mdash; Premium subscription required for Premium Search and exclusive content.</div>';
    }
  }

  function renderPerks(container, perks, status) {
    if (!container) return;
    if (!perks || perks.length === 0) {
      container.innerHTML = '<div class="file-lab-empty">No perks available yet.</div>';
      return;
    }
    const activePlanName = status && status.isPremium && status.active ? status.active.plan_name : null;

    container.innerHTML = perks.map(function (p) {
      const isActive = activePlanName && activePlanName === p.name;
      const buttonHtml = isActive
        ? '<button type="button" class="btn btn-secondary perk-buy-btn" disabled>Active</button>'
        : '<button type="button" class="btn btn-primary perk-buy-btn" data-buy-plan="' + escapeHtml(p.key || '') + '">Buy / Subscribe</button>';

      return (
        '<div class="perk-item">' +
          '<div class="perk-main">' +
            '<div class="perk-name">' + escapeHtml(p.name || '') + '</div>' +
            '<div class="perk-desc">' + escapeHtml(p.description || '') + '</div>' +
          '</div>' +
          '<div class="perk-right">' +
            '<div class="perk-price">' + escapeHtml(p.currency || '₹') + ' ' + escapeHtml(String(p.price || 0)) +
              '<span class="perk-period">' + escapeHtml(p.period || '') + '</span>' +
            '</div>' +
            buttonHtml +
          '</div>' +
        '</div>'
      );
    }).join('');

    container.querySelectorAll('[data-buy-plan]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const planKey = btn.getAttribute('data-buy-plan');
        if (!planKey) return;
        const original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Processing...';
        try {
          const res = await window.nexora.subscription.purchase(planKey);
          if (res && res.success) {
            showToast('Purchase successful!');
            await loadPurchases();
          } else {
            showToast((res && res.error) || 'Purchase failed');
          }
        } catch (err) {
          console.error('purchase failed:', err);
          showToast('Purchase failed');
        } finally {
          if (btn.isConnected) {
            btn.disabled = false;
            btn.textContent = original;
          }
        }
      });
    });
  }

  function renderPurchases(container, purchases) {
    if (!container) return;
    if (!purchases || purchases.length === 0) {
      container.innerHTML = '<div class="file-lab-empty">No purchases yet. Subscription and purchase history will appear here.</div>';
      return;
    }
    const rows = purchases.map(function (p, i) {
      const num = String(i + 1).padStart(2, '0');
      return (
        '<tr>' +
          '<td>' + num + '</td>' +
          '<td class="file-name-cell">' + escapeHtml(p.item_name || '') + '</td>' +
          '<td>' + escapeHtml(p.currency || '₹') + ' ' + escapeHtml(String(p.price || 0)) + '</td>' +
          '<td>' + formatDateTime(p.purchase_date, p.purchase_time) + '</td>' +
        '</tr>'
      );
    }).join('');
    container.innerHTML =
      '<div class="files-table-wrap">' +
        '<table class="files-table">' +
          '<thead><tr><th>#</th><th>Purchase</th><th>Price</th><th>Date &amp; Time</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>';
  }

  async function loadPurchases() {
    const perksEl = document.getElementById('perks-list');
    const purchasesEl = document.getElementById('purchases-list');
    const statusCard = ensureSubscriptionStatusCard();

    try {
      const res = await window.nexora.settings.getPurchases();
      if (!res || !res.success) {
        if (perksEl) perksEl.innerHTML = '<div class="file-lab-empty">Failed to load perks.</div>';
        if (purchasesEl) purchasesEl.innerHTML = '<div class="file-lab-empty">Failed to load purchases.</div>';
        return;
      }
      const perks = res.perks || [];
      const purchases = res.purchases || [];
      const status = res.subscriptionStatus || { isPremium: false, active: null };

      renderSubscriptionStatus(statusCard, status);
      renderPerks(perksEl, perks, status);
      renderPurchases(purchasesEl, purchases);
    } catch (err) {
      console.error('loadPurchases failed:', err);
      if (perksEl) perksEl.innerHTML = '<div class="file-lab-empty">Failed to load perks.</div>';
      if (purchasesEl) purchasesEl.innerHTML = '<div class="file-lab-empty">Failed to load purchases.</div>';
    }
  }

  function setActivePanel(name) {
    if (!panels[name]) return;
    activePanel = name;

    Object.keys(panels).forEach(function (key) {
      if (panels[key]) panels[key].classList.toggle('active', key === name);
    });

    navButtons.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-settings-panel') === name);
    });

    if (name === 'profile') loadProfile();
    else if (name === 'downloads') loadDownloads();
    else if (name === 'purchases') loadPurchases();
  }

  navButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActivePanel(btn.getAttribute('data-settings-panel'));
    });
  });

  const downloadsRefreshBtn = document.getElementById('downloads-refresh-btn');
  if (downloadsRefreshBtn) {
    downloadsRefreshBtn.addEventListener('click', function () {
      loadDownloads();
      showToast('Downloads refreshed');
    });
  }

  /* Password form */
  const pwModeBtns = Array.from(document.querySelectorAll('[data-pw-mode]'));
  let pwMode = 'old';
  const ruleTests = {
    length: function (v) { return v.length >= 8; },
    upper: function (v) { return /[A-Z]/.test(v); },
    lower: function (v) { return /[a-z]/.test(v); },
    number: function (v) { return /[0-9]/.test(v); },
    special: function (v) { return /[!@#$%^&*()_\-+=\[\]{};':"\\|,.<>\/?~`]/.test(v); }
  };

  function setPwMode(mode) {
    pwMode = mode;
    pwModeBtns.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-pw-mode') === mode);
    });
    const oldFields = document.getElementById('pw-old-fields');
    const phraseFields = document.getElementById('pw-phrase-fields');
    if (oldFields) oldFields.style.display = mode === 'old' ? 'block' : 'none';
    if (phraseFields) phraseFields.style.display = mode === 'phrase' ? 'block' : 'none';
  }

  pwModeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setPwMode(btn.getAttribute('data-pw-mode'));
    });
  });

  const newPwInput = document.getElementById('pw-new-password');
  const pwRulesEl = document.getElementById('pw-new-rules');
  function updatePwRules() {
    if (!newPwInput || !pwRulesEl) return;
    const value = newPwInput.value || '';
    pwRulesEl.querySelectorAll('li').forEach(function (li) {
      const key = li.getAttribute('data-pw-rule');
      const fn = ruleTests[key];
      if (fn && fn(value)) li.classList.add('pass');
      else li.classList.remove('pass');
    });
  }
  if (newPwInput) newPwInput.addEventListener('input', updatePwRules);

  function showPwError(msg) {
    const err = document.getElementById('pw-error');
    const succ = document.getElementById('pw-success');
    if (succ) { succ.textContent = ''; succ.classList.remove('show'); }
    if (err) {
      err.textContent = msg || '';
      err.classList.toggle('show', !!msg);
    }
  }

  function showPwSuccess(msg) {
    const err = document.getElementById('pw-error');
    const succ = document.getElementById('pw-success');
    if (err) { err.textContent = ''; err.classList.remove('show'); }
    if (succ) {
      succ.textContent = msg || '';
      succ.classList.toggle('show', !!msg);
    }
  }

  const pwSubmit = document.getElementById('pw-submit');
  if (pwSubmit) {
    pwSubmit.addEventListener('click', async function () {
      showPwError('');
      showPwSuccess('');

      const newPassword = newPwInput ? newPwInput.value : '';
      const confirmNewEl = document.getElementById('pw-confirm-new-password');
      const newPasswordConfirm = confirmNewEl ? confirmNewEl.value : '';

      if (!newPassword) return showPwError('New password is required.');
      if (newPassword !== newPasswordConfirm) return showPwError('New passwords do not match.');

      const payload = { mode: pwMode, newPassword: newPassword, newPasswordConfirm: newPasswordConfirm };
      if (pwMode === 'old') {
        const oldEl = document.getElementById('pw-old-password');
        const oldConfirmEl = document.getElementById('pw-old-confirm');
        payload.oldPassword = oldEl ? oldEl.value : '';
        payload.oldPasswordConfirm = oldConfirmEl ? oldConfirmEl.value : '';
      } else {
        const phraseEl = document.getElementById('pw-recovery-phrase');
        payload.recoveryPhrase = phraseEl ? phraseEl.value : '';
      }

      const originalText = pwSubmit.textContent;
      pwSubmit.disabled = true;
      pwSubmit.textContent = 'Updating...';

      try {
        const res = await window.nexora.settings.changePassword(payload);
        if (res && res.success) {
          showPwSuccess('Password updated successfully.');
          ['pw-old-password','pw-old-confirm','pw-recovery-phrase','pw-new-password','pw-confirm-new-password'].forEach(function (id) {
            const el = document.getElementById(id);
            if (el) el.value = '';
          });
          updatePwRules();
        } else {
          showPwError((res && res.error) || 'Password change failed.');
        }
      } catch (err) {
        console.error('changePassword failed:', err);
        showPwError('Unexpected error while updating password.');
      } finally {
        pwSubmit.disabled = false;
        pwSubmit.textContent = originalText;
      }
    });
  }

  const viewSettings = document.getElementById('view-settings');
  if (viewSettings) {
    const observer = new MutationObserver(function () {
      if (viewSettings.classList.contains('active')) {
        if (activePanel === 'profile') loadProfile();
        else if (activePanel === 'downloads') loadDownloads();
        else if (activePanel === 'purchases') loadPurchases();
      }
    });
    observer.observe(viewSettings, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------------- SIGN OUT (DELETE ACCOUNT) ---------------- */
  const signoutOpenBtn = document.getElementById('signout-open-btn');
  const signoutModal = document.getElementById('signout-confirm-modal');
  const signoutCancelBtn = document.getElementById('signout-cancel-btn');
  const signoutConfirmBtn = document.getElementById('signout-confirm-btn');

  if (signoutOpenBtn && signoutModal) {
    signoutOpenBtn.addEventListener('click', function () {
      signoutModal.classList.add('open');
    });
  }

  if (signoutCancelBtn && signoutModal) {
    signoutCancelBtn.addEventListener('click', function () {
      signoutModal.classList.remove('open');
    });
  }

  if (signoutConfirmBtn) {
    signoutConfirmBtn.addEventListener('click', async function () {
      if (!window.nexora || !window.nexora.auth || !window.nexora.auth.deleteAccount) {
        showToast('Delete API not ready.');
        return;
      }
      signoutConfirmBtn.disabled = true;
      const original = signoutConfirmBtn.textContent;
      signoutConfirmBtn.textContent = 'Deleting...';
      try {
        const res = await window.nexora.auth.deleteAccount();
        if (res && res.success) {
          window.location.replace('login.html');
        } else {
          showToast((res && res.error) || 'Failed to delete account.');
        }
      } catch (err) {
        console.error('delete account failed:', err);
        showToast('Failed to delete account.');
      } finally {
        signoutConfirmBtn.disabled = false;
        signoutConfirmBtn.textContent = original;
      }
    });
  }
  loadProfile();
})();

