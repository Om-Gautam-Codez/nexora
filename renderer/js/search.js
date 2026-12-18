(function () {
  const PORTALS = [
    { key: 'files',      label: 'Files',          icon: '&#128196;' },
    { key: 'folders',    label: 'Folders',        icon: '&#128193;' },
    { key: 'zipfolders', label: 'ZIP Folders',    icon: '&#128230;' },
    { key: 'apps',       label: 'Apps',           icon: '&#128241;' },
    { key: 'videos',     label: 'Videos',         icon: '&#127916;' },
    { key: 'audio',      label: 'Audio',          icon: '&#127925;' },
    { key: 'games',      label: 'Games',          icon: '&#127918;' },
    { key: 'premium',    label: 'Premium Search', icon: '&#11088;', premium: true }
  ];

  const navSearch = document.getElementById('nav-search');
  const navHome = document.getElementById('nav-home');
  const navSettings = document.getElementById('nav-settings');
  const searchMenu = document.getElementById('search-menu');
  const portalToolbar = document.getElementById('portal-toolbar');
  const portalSearchInput = document.getElementById('portal-search-input');
  const portalSortSelect = document.getElementById('portal-sort-select');
  const portalContent = document.getElementById('portal-content');

  let currentPortal = null;
  let currentFolderId = null;
  let currentEntries = [];
  let currentAncestors = [];
  let currentLocked = false;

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
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const y = parts[0], m = parts[1], d = parts[2];
    const month = MONTHS[parseInt(m, 10) - 1] || m;
    const time = timeStr ? timeStr.slice(0, 5) : '';
    return d + ' ' + month + ' ' + y + (time ? ', ' + time : '');
  }

  function portalLabel(key) {
    const p = PORTALS.find(function (x) { return x.key === key; });
    return p ? p.label : key;
  }

  function buildMenu() {
    if (!searchMenu) return;
    searchMenu.innerHTML = PORTALS.map(function (p) {
      return (
        '<button type="button" class="search-menu-item' + (p.premium ? ' premium-item' : '') + '" data-portal="' + p.key + '">' +
          '<span class="menu-icon">' + p.icon + '</span>' +
          '<span>' + p.label + '</span>' +
        '</button>'
      );
    }).join('');

    searchMenu.querySelectorAll('[data-portal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeMenu();
        openPortal(btn.getAttribute('data-portal'));
      });
    });
  }

  function openMenu() { searchMenu.classList.add('open'); }
  function closeMenu() { searchMenu.classList.remove('open'); }
  function toggleMenu() {
    if (searchMenu.classList.contains('open')) closeMenu();
    else openMenu();
  }

  function updateBreadcrumb() {
    if (!window.setBreadcrumb) return;

    const segments = [{ label: 'NEXORA' }];

    if (!currentPortal) {
      segments.push({ label: 'Search' });
      window.setBreadcrumb(segments);
      return;
    }

    segments.push({ label: portalLabel(currentPortal) });

    if ((currentPortal === 'folders' || currentPortal === 'zipfolders' || currentPortal === 'premium') && currentFolderId !== null) {
      const rootSeg = segments[1];
      rootSeg.onClick = function () {
        currentFolderId = null;
        loadPortal(currentPortal);
      };

      currentAncestors.forEach(function (anc) {
        segments.push({
          label: anc.name,
          onClick: function () { enterFolder(anc.id); }
        });
      });
    }

    window.setBreadcrumb(segments);
  }

  async function openPortal(portalKey) {
    currentPortal = portalKey;
    currentFolderId = null;
    currentAncestors = [];
    currentLocked = false;
    currentEntries = [];

    if (portalSearchInput) portalSearchInput.value = '';
    if (portalSortSelect) portalSortSelect.value = 'name';

    if (window.switchView) window.switchView('search');

    await loadPortal(portalKey);
  }

  async function loadPortal(portalKey) {
    if (!portalKey) return;
    try {
      const res = await window.nexora.search.portal(portalKey);
      if (!res || !res.success) {
        showToast('Failed to load portal');
        return;
      }

      currentLocked = !!res.locked;

      if (currentLocked) {
        currentEntries = [];
        renderPortal();
        updateBreadcrumb();
        return;
      }

      const items = res.items || [];

      currentEntries = items.map(function (item) {
        const isFolderType = item.item_type === 'folder' || item.item_type === 'zipfolder';
        if (isFolderType) {
          return {
            type: 'folder',
            folderId: item.folderId,
            name: item.name,
            category: item.category,
            size_bytes: item.size_bytes,
            uploaded_at: item.uploaded_at,
            upload_date: item.upload_date,
            upload_time: item.upload_time,
            item_type: item.item_type
          };
        }
        return {
          type: 'file',
          item: item,
          name: item.name,
          category: item.category,
          size_bytes: item.size_bytes,
          uploaded_at: item.uploaded_at,
          upload_date: item.upload_date,
          upload_time: item.upload_time,
          item_type: item.item_type
        };
      });

      currentFolderId = null;
      currentAncestors = [];
      renderPortal();
      updateBreadcrumb();
    } catch (err) {
      console.error('loadPortal failed:', err);
      showToast('Portal load failed');
    }
  }

  async function enterFolder(folderId) {
    try {
      const res = await window.nexora.search.folderChildren(folderId, currentPortal);
      if (!res || !res.success) {
        showToast((res && res.error) || 'Failed to open folder');
        return;
      }

      currentFolderId = folderId;
      currentAncestors = res.ancestors || [];
      currentLocked = false;

      const folderEntries = (res.childFolders || []).map(function (f) {
        return {
          type: 'folder',
          folderId: f.id,
          name: f.name,
          category: currentPortal === 'zipfolders' ? 'ZIP Folders' : 'Folders',
          size_bytes: f.total_size_bytes,
          uploaded_at: f.uploaded_at,
          upload_date: f.upload_date,
          upload_time: f.upload_time,
          item_type: 'folder'
        };
      });

      const fileEntries = (res.childFiles || []).map(function (item) {
        return {
          type: 'file',
          item: item,
          name: item.name,
          category: item.category,
          size_bytes: item.size_bytes,
          uploaded_at: item.uploaded_at,
          upload_date: item.upload_date,
          upload_time: item.upload_time,
          item_type: item.item_type
        };
      });

      currentEntries = folderEntries.concat(fileEntries);

      if (portalSearchInput) portalSearchInput.value = '';
      renderPortal();
      updateBreadcrumb();
    } catch (err) {
      console.error('enterFolder failed:', err);
      showToast('Folder open failed');
    }
  }

  function currentQuery() {
    return portalSearchInput ? portalSearchInput.value.trim().toLowerCase() : '';
  }

  function currentSort() {
    return portalSortSelect ? portalSortSelect.value : 'name';
  }

  function applyFilterSort(entries) {
    const q = currentQuery();
    let out = entries.slice();

    if (q) {
      out = out.filter(function (e) {
        return String(e.name || '').toLowerCase().includes(q);
      });
    }

    const sortBy = currentSort();
    if (sortBy === 'name') {
      out.sort(function (a, b) {
        return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
      });
    } else if (sortBy === 'time') {
      out.sort(function (a, b) {
        return String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || ''));
      });
    }

    return out;
  }

  function iconForEntry(entry) {
    if (entry.type === 'folder') return '&#128193;';
    const cat = entry.category || 'Files';
    if (cat === 'Images') return '&#128444;';
    if (cat === 'Audio') return '&#127925;';
    if (cat === 'Videos') return '&#9654;';
    if (cat === 'Apps') return '&#128241;';
    if (cat === 'Games') return '&#127918;';
    if (cat === 'ZIP Folders') return '&#128230;';
    return '&#128196;';
  }

  function renderAppEntry(entry) {
    const item = entry.item || {};
    const metaParts = [];
    if (item.version) metaParts.push('v' + item.version);
    if (item.developer) metaParts.push(item.developer);
    if (item.app_type) metaParts.push(item.app_type);
    if (item.supported_os) metaParts.push(item.supported_os);
    metaParts.push(formatBytes(item.size_bytes));
    metaParts.push(formatDateTime(item.upload_date, item.upload_time));

    const descHtml = item.description
      ? '<div class="app-desc">' + escapeHtml(item.description) + '</div>'
      : '';

    return (
      '<div class="portal-item app-card">' +
        '<div class="portal-item-icon">' + iconForEntry(entry) + '</div>' +
        '<div class="portal-item-main">' +
          '<div class="portal-item-name">' + escapeHtml(item.name || '') + '</div>' +
          '<div class="app-meta">' + escapeHtml(metaParts.join(' · ')) + '</div>' +
          descHtml +
        '</div>' +
        '<div class="portal-item-actions">' +
          '<button type="button" class="row-btn" data-app-details="' + item.id + '">Details</button>' +
          '<button type="button" class="row-btn download-btn" data-app-download="' + item.id + '">&#11015; Download</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderMediaEntry(entry, portalKey) {
    const item = entry.item || {};
    const icon = portalKey === 'videos' ? '&#9654;' : '&#127925;';
    return (
      '<div class="portal-item media-item">' +
        '<div class="portal-item-icon media-icon">' + icon + '</div>' +
        '<div class="portal-item-main">' +
          '<div class="portal-item-name">' + escapeHtml(item.name || '') + '</div>' +
          '<div class="portal-item-meta">' + formatBytes(item.size_bytes) + ' &middot; ' + formatDateTime(item.upload_date, item.upload_time) + '</div>' +
        '</div>' +
        '<div class="portal-item-actions">' +
          '<button type="button" class="row-btn download-btn" data-download-file="' + item.id + '">&#11015; Download</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderEntry(entry) {
    if (currentPortal === 'apps' || currentPortal === 'games') {
      return renderAppEntry(entry);
    }
    if (currentPortal === 'videos' || currentPortal === 'audio') {
      return renderMediaEntry(entry, currentPortal);
    }

    if (currentPortal === 'premium' && entry.type !== 'folder') {
      const item = entry.item || {};
      const cat = item.category || '';
      if (cat === 'Apps' || cat === 'Games' || item.item_type === 'app' || item.item_type === 'game') {
        return renderAppEntry(entry);
      }
      if (cat === 'Videos') return renderMediaEntry(entry, 'videos');
      if (cat === 'Audio') return renderMediaEntry(entry, 'audio');
    }

    const icon = iconForEntry(entry);
    const name = escapeHtml(entry.name || '');
    const meta = escapeHtml(entry.category || '') + ' &middot; ' + formatBytes(entry.size_bytes) + ' &middot; ' + formatDateTime(entry.upload_date, entry.upload_time);

    let nameHtml = '<div class="portal-item-name">' + name + '</div>';
    if (entry.type === 'folder' && entry.folderId) {
      nameHtml = '<div class="portal-item-name clickable" data-enter-folder="' + entry.folderId + '">' + name + '</div>';
    }

    let actions = '';
    if (entry.type === 'folder') {
      if (entry.folderId) {
        actions =
          '<button type="button" class="row-btn" data-enter-folder="' + entry.folderId + '">&#128194; Open</button>' +
          '<button type="button" class="row-btn folder-btn" data-download-folder="' + entry.folderId + '">&#128193; Folder</button>' +
          '<button type="button" class="row-btn zip-btn" data-download-zip="' + entry.folderId + '">&#128230; ZIP</button>';
      }
    } else {
      actions = '<button type="button" class="row-btn download-btn" data-download-file="' + entry.item.id + '">&#11015; Download</button>';
    }

    return (
      '<div class="portal-item">' +
        '<div class="portal-item-icon">' + icon + '</div>' +
        '<div class="portal-item-main">' +
          nameHtml +
          '<div class="portal-item-meta">' + meta + '</div>' +
        '</div>' +
        '<div class="portal-item-actions">' + actions + '</div>' +
      '</div>'
    );
  }

  function findEntryByItemId(id) {
    return currentEntries.find(function (e) {
      return e.item && e.item.id === id;
    });
  }

  function renderPortal() {
    if (!portalContent) return;

    if (portalToolbar) {
      portalToolbar.style.display = (currentPortal && !currentLocked) ? 'flex' : 'none';
    }

    if (!currentPortal) {
      portalContent.innerHTML = '<div class="portal-empty">Choose a category from the SEARCH menu.</div>';
      return;
    }

    if (currentLocked) {
      portalContent.innerHTML =
        '<div class="portal-locked-card">' +
          '<div class="portal-locked-icon">&#128274;</div>' +
          '<div class="portal-locked-title">Premium Content</div>' +
          '<div class="portal-locked-text">Premium subscription required. Your account does not currently have premium access.</div>' +
        '</div>';
      return;
    }

    const filtered = applyFilterSort(currentEntries);

    if (filtered.length === 0) {
      portalContent.innerHTML = '<div class="portal-empty">No items found' + (currentQuery() ? ' for "' + escapeHtml(currentQuery()) + '"' : '') + '.</div>';
      return;
    }

    const rows = filtered.map(renderEntry).join('');
    portalContent.innerHTML = '<div class="portal-list" id="portal-list">' + rows + '</div>';

    portalContent.querySelectorAll('[data-enter-folder]').forEach(function (el) {
      el.addEventListener('click', function () {
        enterFolder(parseInt(el.getAttribute('data-enter-folder'), 10));
      });
    });

    portalContent.querySelectorAll('[data-download-folder]').forEach(function (el) {
      el.addEventListener('click', async function () {
        const id = parseInt(el.getAttribute('data-download-folder'), 10);
        try {
          const res = await window.nexora.folders.downloadByIdAsFolder(id);
          if (res && res.success) showToast('Folder saved to ' + res.destination);
          else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
        } catch (err) {
          showToast('Folder download failed');
        }
      });
    });

    portalContent.querySelectorAll('[data-download-zip]').forEach(function (el) {
      el.addEventListener('click', async function () {
        const id = parseInt(el.getAttribute('data-download-zip'), 10);
        try {
          const res = await window.nexora.folders.downloadByIdAsZip(id);
          if (res && res.success) showToast('ZIP saved to ' + res.destination);
          else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
        } catch (err) {
          showToast('ZIP download failed');
        }
      });
    });

    portalContent.querySelectorAll('[data-download-file]').forEach(function (el) {
      el.addEventListener('click', async function () {
        const id = parseInt(el.getAttribute('data-download-file'), 10);
        try {
          const res = await window.nexora.files.download(id);
          if (res && res.success) showToast('Saved to ' + res.destination);
          else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
        } catch (err) {
          showToast('Download failed');
        }
      });
    });

    portalContent.querySelectorAll('[data-app-details]').forEach(function (el) {
      el.addEventListener('click', function () {
        const id = parseInt(el.getAttribute('data-app-details'), 10);
        const entry = findEntryByItemId(id);
        if (entry && window.NexoraApps) window.NexoraApps.openDetails(entry.item);
      });
    });

    portalContent.querySelectorAll('[data-app-download]').forEach(function (el) {
      el.addEventListener('click', function () {
        const id = parseInt(el.getAttribute('data-app-download'), 10);
        const entry = findEntryByItemId(id);
        if (entry && window.NexoraApps) window.NexoraApps.requestDownload(entry.item);
      });
    });
  }

  if (portalSearchInput) {
    portalSearchInput.addEventListener('input', function () { renderPortal(); });
  }
  if (portalSortSelect) {
    portalSortSelect.addEventListener('change', function () { renderPortal(); });
  }

  if (navSearch) {
    navSearch.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu();
    });
  }

  document.addEventListener('click', function (e) {
    if (!searchMenu) return;
    if (searchMenu.contains(e.target) || (navSearch && e.target === navSearch)) return;
    closeMenu();
  });

  if (navHome) navHome.addEventListener('click', closeMenu);
  if (navSettings) navSettings.addEventListener('click', closeMenu);

  buildMenu();

  if (window.NexoraApps) {
    window.NexoraApps.onUpdated = function () {
      if (currentPortal === 'apps' || currentPortal === 'games' || currentPortal === 'premium') {
        loadPortal(currentPortal);
      }
    };
  }
})();
