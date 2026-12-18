(function () {
  const listEl = document.getElementById('saved-credentials-list');
  let savedItems = [];
  const revealed = new Set();

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function render() {
    if (!listEl) return;

    if (!savedItems || savedItems.length === 0) {
      listEl.innerHTML = '<div class="file-lab-empty">No saved passwords yet. Save one during Log In or Sign Up.</div>';
      return;
    }

    const rows = savedItems.map(function (item) {
      const isRevealed = revealed.has(item.name);
      const shown = isRevealed ? item.password : '••••••••';
      return (
        '<div class="saved-cred-row">' +
          '<div class="saved-cred-name">' + escapeHtml(item.name) + '</div>' +
          '<div class="saved-cred-pass">' + escapeHtml(shown) + '</div>' +
          '<div class="saved-cred-actions">' +
            '<button type="button" class="row-btn eye-toggle-btn" data-name="' + escapeHtml(item.name) + '">' + (isRevealed ? '&#128584; Hide' : '&#128065; Show') + '</button>' +
            '<button type="button" class="row-btn delete-btn saved-delete-btn" data-name="' + escapeHtml(item.name) + '">&#128465; Remove</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    listEl.innerHTML = '<div class="saved-cred-list">' + rows + '</div>';

    listEl.querySelectorAll('.eye-toggle-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const name = btn.getAttribute('data-name');
        if (revealed.has(name)) revealed.delete(name);
        else revealed.add(name);
        render();
      });
    });

    listEl.querySelectorAll('.saved-delete-btn').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const name = btn.getAttribute('data-name');
        if (!confirm('Remove saved password for "' + name + '"?')) return;
        try {
          await window.nexora.credentials.delete(name);
          showToast('Removed saved password');
          await load();
        } catch (err) {
          showToast('Failed to remove saved password');
        }
      });
    });
  }

  async function load() {
    try {
      const res = await window.nexora.credentials.list();
      if (res && res.success) {
        savedItems = res.items || [];
        render();
      }
    } catch (err) {
      console.error('credentials load failed:', err);
    }
  }

  const viewSettings = document.getElementById('view-settings');
  if (viewSettings) {
    const observer = new MutationObserver(function () {
      if (viewSettings.classList.contains('active')) load();
    });
    observer.observe(viewSettings, { attributes: true, attributeFilter: ['class'] });
  }

  load();
})();
