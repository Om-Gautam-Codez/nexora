(function () {
  const CATEGORIES = [
    { key: 'Files',      icon: '&#128196;' },
    { key: 'Folders',    icon: '&#128193;' },
    { key: 'ZIP Folders',icon: '&#128230;' },
    { key: 'Images',     icon: '&#128444;' },
    { key: 'Apps',       icon: '&#128241;' },
    { key: 'Audio',      icon: '&#127925;' },
    { key: 'Videos',     icon: '&#127916;' },
    { key: 'Games',      icon: '&#127918;' }
  ];

  const statusText = document.getElementById('archive-status-text');
  const setPwBtn = document.getElementById('archive-set-password-btn');
  const changePwBtn = document.getElementById('archive-change-password-btn');
  const categoriesBar = document.getElementById('archive-categories-bar');
  const categoryTitle = document.getElementById('archive-category-title');
  const searchInput = document.getElementById('archive-search-input');
  const sortSelect = document.getElementById('archive-sort-select');
  const uploadBtn = document.getElementById('archive-upload-btn');
  const emptyEl = document.getElementById('archive-empty');
  const listEl = document.getElementById('archive-list');

  const setModal = document.getElementById('archive-set-modal');
  const setFormError = document.getElementById('archive-set-error');
  const setPasswordInput = document.getElementById('archive-set-password');
  const setConfirmInput = document.getElementById('archive-set-confirm');
  const setRecoveryInput = document.getElementById('archive-set-recovery');
  const setRulesEl = document.getElementById('archive-set-rules');
  const setSubmitBtn = document.getElementById('archive-set-submit');
  const setCancelBtn = document.getElementById('archive-set-cancel');

  const changeModal = document.getElementById('archive-change-modal');
  const changeError = document.getElementById('archive-change-error');
  const changeModeBtns = Array.from(document.querySelectorAll('[data-archive-pw-mode]'));
  const changeOldFields = document.getElementById('archive-change-old-fields');
  const changePhraseFields = document.getElementById('archive-change-phrase-fields');
  const changeOldInput = document.getElementById('archive-change-old-password');
  const changeOldConfirm = document.getElementById('archive-change-old-confirm');
  const changePhraseInput = document.getElementById('archive-change-phrase');
  const changeNewInput = document.getElementById('archive-change-new-password');
  const changeNewConfirm = document.getElementById('archive-change-confirm-new-password');
  const changeRulesEl = document.getElementById('archive-change-rules');
  const changeSubmitBtn = document.getElementById('archive-change-submit');
  const changeCancelBtn = document.getElementById('archive-change-cancel');

  const unlockModal = document.getElementById('archive-unlock-modal');
  const unlockItemNameEl = document.getElementById('archive-unlock-item-name');
  const unlockInput = document.getElementById('archive-unlock-password');
  const unlockError = document.getElementById('archive-unlock-error');
  const unlockSubmitBtn = document.getElementById('archive-unlock-submit');
  const unlockCancelBtn = document.getElementById('archive-unlock-cancel');

  let archiveIsSet = false;
  let selectedCategory = 'Files';
  let items = [];
  let counts = {};
  let pendingLockItemId = null;
  let unlockingItem = null;
  let changeMode = 'old';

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

  const ruleTests = {
    length: function (v) { return v.length >= 8; },
    upper: function (v) { return /[A-Z]/.test(v); },
    lower: function (v) { return /[a-z]/.test(v); },
    number: function (v) { return /[0-9]/.test(v); },
    special: function (v) { return /[!@#$%^&*()_\-+=\[\]{};':"\\|,.<>\/?~`]/.test(v); }
  };

  function updateRules(input, rulesEl, attrName) {
    if (!input || !rulesEl) return;
    const v = input.value || '';
    rulesEl.querySelectorAll('li').forEach(function (li) {
      const key = li.getAttribute(attrName);
      const fn = ruleTests[key];
      if (fn && fn(v)) li.classList.add('pass');
      else li.classList.remove('pass');
    });
  }

  function showModalError(el, msg) {
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('show', !!msg);
  }

  /* ---------------- STATUS ---------------- */
  async function loadStatus() {
    try {
      const res = await window.nexora.archive.status();
      if (!res || !res.success) return;
      archiveIsSet = !!res.isSet;

      if (statusText) {
        statusText.textContent = archiveIsSet
          ? 'Archive password is set. You can lock and unlock archived items.'
          : 'No archive password set yet. Set one to enable locking archived items.';
      }

      if (setPwBtn) setPwBtn.style.display = archiveIsSet ? 'none' : 'inline-flex';
      if (changePwBtn) changePwBtn.style.display = archiveIsSet ? 'inline-flex' : 'none';
    } catch (err) {
      console.error('archive status failed:', err);
    }
  }

  /* ---------------- CATEGORIES ---------------- */
  function renderCategories() {
    if (!categoriesBar) return;
    categoriesBar.innerHTML = CATEGORIES.map(function (c) {
      const active = c.key === selectedCategory ? ' active' : '';
      const count = counts[c.key] || 0;
      return (
        '<button type="button" class="archive-cat-btn' + active + '" data-cat="' + escapeHtml(c.key) + '">' +
          '<span>' + c.icon + '</span>' +
          '<span>' + escapeHtml(c.key) + '</span>' +
          '<span class="archive-cat-count">' + count + '</span>' +
        '</button>'
      );
    }).join('');

    categoriesBar.querySelectorAll('[data-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectCategory(btn.getAttribute('data-cat'));
      });
    });
  }

  async function loadCounts() {
    try {
      const res = await window.nexora.archive.counts();
      if (res && res.success) {
        counts = res.counts || {};
        renderCategories();
      }
    } catch (err) {
      console.error('archive counts failed:', err);
    }
  }

  function selectCategory(cat) {
    selectedCategory = cat;
    if (categoryTitle) categoryTitle.textContent = cat;
    if (searchInput) searchInput.value = '';
    renderCategories();
    loadCategory();
  }

  async function loadCategory() {
    try {
      const res = await window.nexora.archive.listCategory(selectedCategory);
      if (!res || !res.success) return;
      items = res.items || [];
      renderList();
    } catch (err) {
      console.error('archive list failed:', err);
    }
  }

  /* ---------------- LIST ---------------- */
  function iconForItem(item) {
    if (item.item_type === 'folder') return '&#128193;';
    if (item.item_type === 'zipfolder') return '&#128230;';
    if (item.category === 'Images') return '&#128444;';
    if (item.category === 'Audio') return '&#127925;';
    if (item.category === 'Videos') return '&#127916;';
    if (item.category === 'Apps') return '&#128241;';
    if (item.category === 'Games') return '&#127918;';
    return '&#128196;';
  }

  function renderList() {
    if (!listEl || !emptyEl) return;
    const q = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const sortBy = sortSelect ? sortSelect.value : 'name';

    let filtered = items.slice();
    if (q) filtered = filtered.filter(function (it) { return String(it.name || '').toLowerCase().includes(q); });

    if (sortBy === 'time') {
      filtered.sort(function (a, b) { return String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || '')); });
    } else {
      filtered.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }); });
    }

    if (filtered.length === 0) {
      emptyEl.style.display = 'block';
      emptyEl.textContent = q
        ? 'No items found for "' + q + '" in ' + selectedCategory + '.'
        : 'No archived items in ' + selectedCategory + ' yet. Use "+ Upload" to add.';
      listEl.innerHTML = '';
      return;
    }

    emptyEl.style.display = 'none';

    const rows = filtered.map(function (item, i) {
      const num = String(i + 1).padStart(2, '0');
      const locked = Number(item.lock_status) === 1;
      const isFolder = item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based';
      let actions = '';

      if (locked) {
        actions =
          '<button type="button" class="row-btn" data-action="unlock" data-id="' + item.id + '">&#128275; Unlock</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      } else {
        actions = '<button type="button" class="row-btn" data-action="lock" data-id="' + item.id + '">&#128274; Lock</button>';
        if (isFolder) {
          actions +=
            '<button type="button" class="row-btn folder-btn" data-action="download-folder" data-id="' + item.id + '">&#128193; Folder</button>' +
            '<button type="button" class="row-btn zip-btn" data-action="download-zip" data-id="' + item.id + '">&#128230; ZIP</button>';
        } else {
          actions += '<button type="button" class="row-btn download-btn" data-action="download-file" data-id="' + item.id + '">&#11015; Download</button>';
        }
        actions +=
          '<button type="button" class="row-btn" data-action="unarchive" data-id="' + item.id + '">&#8617; Unarchive</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      }

      return (
        '<div class="archive-item">' +
          '<div class="archive-item-icon">' + iconForItem(item) + '</div>' +
          '<div class="archive-lock-badge" title="' + (locked ? 'Locked' : 'Unlocked') + '">' + (locked ? '&#128274;' : '&#128275;') + '</div>' +
          '<div class="archive-item-main">' +
            '<div class="archive-item-name" title="' + escapeHtml(item.name) + '">' + num + '. ' + escapeHtml(item.name) + '</div>' +
            '<div class="archive-item-meta">' + escapeHtml(item.category || '') + ' &middot; ' + formatBytes(item.size_bytes) + ' &middot; ' + formatDateTime(item.upload_date, item.upload_time) + '</div>' +
          '</div>' +
          '<div class="archive-item-actions">' + actions + '</div>' +
        '</div>'
      );
    }).join('');

    listEl.innerHTML = rows;

    listEl.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.getAttribute('data-action');
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const item = items.find(function (x) { return x.id === id; });
        if (!item) return;

        if (action === 'lock') handleLock(item);
        else if (action === 'unlock') openUnlockModal(item);
        else if (action === 'download-file') downloadFile(item);
        else if (action === 'download-folder') downloadFolder(item);
        else if (action === 'download-zip') downloadZip(item);
        else if (action === 'unarchive') handleUnarchive(item);
        else if (action === 'delete') handleDelete(item);
      });
    });
  }

  /* ---------------- ACTIONS ---------------- */
  async function handleLock(item) {
    if (!archiveIsSet) {
      pendingLockItemId = item.id;
      openSetModal();
      return;
    }
    try {
      const res = await window.nexora.archive.lockItem(item.id);
      if (res && res.success) {
        showToast('Item locked');
        await loadCategory();
      } else if (res && res.needsSetup) {
        pendingLockItemId = item.id;
        openSetModal();
      } else {
        showToast((res && res.error) || 'Lock failed');
      }
    } catch (err) {
      showToast('Lock failed');
    }
  }

  function openUnlockModal(item) {
    unlockingItem = item;
    if (unlockItemNameEl) unlockItemNameEl.textContent = item.name;
    if (unlockInput) unlockInput.value = '';
    showModalError(unlockError, '');
    unlockModal.classList.add('open');
  }

  async function handleUnarchive(item) {
    try {
      const res = await window.nexora.archive.unarchiveItem(item.id);
      if (res && res.success) {
        showToast('Item moved back to Your Uploads');
        await loadCategory();
        await loadCounts();
      } else {
        showToast((res && res.error) || 'Unarchive failed');
      }
    } catch (err) {
      showToast('Unarchive failed');
    }
  }

  async function handleDelete(item) {
    if (!confirm('Delete this archived item permanently? This cannot be undone.')) return;
    try {
      const res = await window.nexora.archive.deleteItem(item.id);
      if (res && res.success) {
        showToast('Deleted');
        await loadCategory();
        await loadCounts();
      } else {
        showToast((res && res.error) || 'Delete failed');
      }
    } catch (err) {
      showToast('Delete failed');
    }
  }

  async function downloadFile(item) {
    try {
      const res = await window.nexora.archive.downloadFile(item.id);
      if (res && res.success) showToast('Saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      showToast('Download failed');
    }
  }

  async function downloadFolder(item) {
    try {
      const res = await window.nexora.archive.downloadFolderAsFolder(item.id);
      if (res && res.success) showToast('Folder saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      showToast('Folder download failed');
    }
  }

  async function downloadZip(item) {
    try {
      const res = await window.nexora.archive.downloadFolderAsZip(item.id);
      if (res && res.success) showToast('ZIP saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      showToast('ZIP download failed');
    }
  }

  async function handleUpload() {
    try {
      const res = await window.nexora.archive.pickAndUpload(selectedCategory);
      if (res && res.success) {
        const count = res.items ? res.items.length : 0;
        showToast('Archived ' + count + ' item' + (count === 1 ? '' : 's'));
        if (res.errors && res.errors.length > 0) {
          const first = res.errors[0];
          showToast('Some items skipped: ' + (first.error || 'invalid category'));
        }
        await loadCategory();
        await loadCounts();
      } else if (res && res.error && res.error !== 'Cancelled') {
        showToast(res.error);
      }
    } catch (err) {
      showToast('Archive upload failed');
    }
  }

  /* ---------------- SET ARCHIVE PASSWORD MODAL ---------------- */
  function openSetModal() {
    showModalError(setFormError, '');
    if (setPasswordInput) setPasswordInput.value = '';
    if (setConfirmInput) setConfirmInput.value = '';
    if (setRecoveryInput) setRecoveryInput.value = '';
    updateRules(setPasswordInput, setRulesEl, 'data-archive-rule');
    setModal.classList.add('open');
  }

  if (setPwBtn) setPwBtn.addEventListener('click', function () { pendingLockItemId = null; openSetModal(); });
  if (setCancelBtn) setCancelBtn.addEventListener('click', function () {
    pendingLockItemId = null;
    setModal.classList.remove('open');
  });
  if (setPasswordInput) setPasswordInput.addEventListener('input', function () {
    updateRules(setPasswordInput, setRulesEl, 'data-archive-rule');
  });

  if (setSubmitBtn) {
    setSubmitBtn.addEventListener('click', async function () {
      showModalError(setFormError, '');
      const password = setPasswordInput ? setPasswordInput.value : '';
      const confirmPassword = setConfirmInput ? setConfirmInput.value : '';
      const recoveryPhrase = setRecoveryInput ? setRecoveryInput.value : '';

      setSubmitBtn.disabled = true;
      try {
        const res = await window.nexora.archive.setPassword({ password, confirmPassword, recoveryPhrase });
        if (res && res.success) {
          setModal.classList.remove('open');
          showToast('Archive password set');
          await loadStatus();
          if (pendingLockItemId) {
            const id = pendingLockItemId;
            pendingLockItemId = null;
            const lockRes = await window.nexora.archive.lockItem(id);
            if (lockRes && lockRes.success) showToast('Item locked');
            await loadCategory();
          }
        } else {
          showModalError(setFormError, (res && res.error) || 'Failed to set archive password.');
        }
      } catch (err) {
        showModalError(setFormError, 'Unexpected error.');
      } finally {
        setSubmitBtn.disabled = false;
      }
    });
  }

  /* ---------------- CHANGE ARCHIVE PASSWORD MODAL ---------------- */
  function setChangeMode(mode) {
    changeMode = mode;
    changeModeBtns.forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-archive-pw-mode') === mode);
    });
    if (changeOldFields) changeOldFields.style.display = mode === 'old' ? 'block' : 'none';
    if (changePhraseFields) changePhraseFields.style.display = mode === 'phrase' ? 'block' : 'none';
  }

  changeModeBtns.forEach(function (b) {
    b.addEventListener('click', function () { setChangeMode(b.getAttribute('data-archive-pw-mode')); });
  });

  function openChangeModal() {
    showModalError(changeError, '');
    [changeOldInput, changeOldConfirm, changePhraseInput, changeNewInput, changeNewConfirm].forEach(function (el) {
      if (el) el.value = '';
    });
    setChangeMode('old');
    updateRules(changeNewInput, changeRulesEl, 'data-archive-change-rule');
    changeModal.classList.add('open');
  }

  if (changePwBtn) changePwBtn.addEventListener('click', openChangeModal);
  if (changeCancelBtn) changeCancelBtn.addEventListener('click', function () { changeModal.classList.remove('open'); });
  if (changeNewInput) changeNewInput.addEventListener('input', function () {
    updateRules(changeNewInput, changeRulesEl, 'data-archive-change-rule');
  });

  if (changeSubmitBtn) {
    changeSubmitBtn.addEventListener('click', async function () {
      showModalError(changeError, '');
      const payload = {
        mode: changeMode,
        newPassword: changeNewInput ? changeNewInput.value : '',
        newPasswordConfirm: changeNewConfirm ? changeNewConfirm.value : '',
        oldPassword: changeOldInput ? changeOldInput.value : '',
        oldPasswordConfirm: changeOldConfirm ? changeOldConfirm.value : '',
        recoveryPhrase: changePhraseInput ? changePhraseInput.value : ''
      };

      changeSubmitBtn.disabled = true;
      try {
        const res = await window.nexora.archive.changePassword(payload);
        if (res && res.success) {
          changeModal.classList.remove('open');
          showToast('Archive password updated');
          await loadStatus();
        } else {
          showModalError(changeError, (res && res.error) || 'Failed to change archive password.');
        }
      } catch (err) {
        showModalError(changeError, 'Unexpected error.');
      } finally {
        changeSubmitBtn.disabled = false;
      }
    });
  }

  /* ---------------- UNLOCK MODAL ---------------- */
  if (unlockCancelBtn) unlockCancelBtn.addEventListener('click', function () {
    unlockingItem = null;
    unlockModal.classList.remove('open');
  });

  if (unlockSubmitBtn) {
    unlockSubmitBtn.addEventListener('click', async function () {
      if (!unlockingItem) return;
      showModalError(unlockError, '');
      const password = unlockInput ? unlockInput.value : '';
      if (!password) return showModalError(unlockError, 'Enter archive password.');

      unlockSubmitBtn.disabled = true;
      try {
        const res = await window.nexora.archive.unlockItem(unlockingItem.id, password);
        if (res && res.success) {
          unlockModal.classList.remove('open');
          unlockingItem = null;
          showToast('Item unlocked');
          await loadCategory();
        } else {
          showModalError(unlockError, (res && res.error) || 'Unlock failed.');
        }
      } catch (err) {
        showModalError(unlockError, 'Unexpected error.');
      } finally {
        unlockSubmitBtn.disabled = false;
      }
    });
  }

  /* ---------------- EVENTS ---------------- */
  if (searchInput) searchInput.addEventListener('input', renderList);
  if (sortSelect) sortSelect.addEventListener('change', renderList);
  if (uploadBtn) uploadBtn.addEventListener('click', handleUpload);

  function initArchive() {
    loadStatus();
    loadCounts();
    renderCategories();
    selectCategory(selectedCategory);
  }

  const archivePanel = document.getElementById('settings-panel-archive');
  const viewSettings = document.getElementById('view-settings');

  function maybeLoad() {
    if (!archivePanel || !viewSettings) return;
    if (viewSettings.classList.contains('active') && archivePanel.classList.contains('active')) {
      loadStatus();
      loadCounts();
      loadCategory();
    }
  }

  if (archivePanel) {
    const obs = new MutationObserver(maybeLoad);
    obs.observe(archivePanel, { attributes: true, attributeFilter: ['class'] });
  }
  if (viewSettings) {
    const obs2 = new MutationObserver(maybeLoad);
    obs2.observe(viewSettings, { attributes: true, attributeFilter: ['class'] });
  }

  initArchive();
})();

