(function () {
  const uploadBtn = document.getElementById('file-upload-btn');
  const folderUploadBtn = document.getElementById('folder-upload-btn');
  const zipUploadBtn = document.getElementById('zip-upload-btn');
  const refreshBtn = document.getElementById('file-refresh-btn');
  const listEl = document.getElementById('file-lab-list');
  const emptyEl = document.getElementById('file-lab-empty');
  const countLabel = document.getElementById('file-count-label');

  let currentItems = [];

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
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

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function findItemById(id) {
    return currentItems.find(function (i) { return i.id === id; });
  }

  function renderItems(items) {
    currentItems = Array.isArray(items) ? items : [];

    if (currentItems.length === 0) {
      emptyEl.style.display = 'block';
      listEl.innerHTML = '';
      countLabel.textContent = '0 items';
      return;
    }
    emptyEl.style.display = 'none';
    countLabel.textContent = currentItems.length + (currentItems.length === 1 ? ' item' : ' items');

    const rows = currentItems.map(function (item, i) {
      const num = String(i + 1).padStart(2, '0');
      const isFolderType = item.item_type === 'folder' || item.item_type === 'zipfolder';
      const isFolderBasedApp = item.app_type === 'Folder-based';
      const isAppOrGame = item.category === 'Apps' || item.category === 'Games' || item.item_type === 'app' || item.item_type === 'game';
      const isPremium = Number(item.is_premium) === 1;

      let actionsHtml = '';

      if (isFolderBasedApp) {
        actionsHtml =
          '<button type="button" class="row-btn folder-btn" data-action="app-dl-folder" data-id="' + item.id + '">&#128193; Folder</button>' +
          '<button type="button" class="row-btn zip-btn" data-action="app-dl-zip" data-id="' + item.id + '">&#128230; ZIP</button>' +
          '<button type="button" class="row-btn premium-btn" data-action="toggle-premium" data-id="' + item.id + '">' + (isPremium ? '&#9733; Premium' : '&#9734; Make Premium') + '</button>' +
          '<button type="button" class="row-btn" data-action="archive" data-id="' + item.id + '">&#128451; Archive</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      } else if (isFolderType) {
        actionsHtml =
          '<button type="button" class="row-btn folder-btn" data-action="download-folder" data-id="' + item.id + '">&#128193; Folder</button>' +
          '<button type="button" class="row-btn zip-btn" data-action="download-zip" data-id="' + item.id + '">&#128230; ZIP</button>' +
          '<button type="button" class="row-btn premium-btn" data-action="toggle-premium" data-id="' + item.id + '">' + (isPremium ? '&#9733; Premium' : '&#9734; Make Premium') + '</button>' +
          '<button type="button" class="row-btn" data-action="archive" data-id="' + item.id + '">&#128451; Archive</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      } else if (isAppOrGame) {
        actionsHtml =
          '<button type="button" class="row-btn download-btn" data-action="app-download" data-id="' + item.id + '">&#11015; Download</button>' +
          '<button type="button" class="row-btn premium-btn" data-action="toggle-premium" data-id="' + item.id + '">' + (isPremium ? '&#9733; Premium' : '&#9734; Make Premium') + '</button>' +
          '<button type="button" class="row-btn" data-action="archive" data-id="' + item.id + '">&#128451; Archive</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      } else {
        actionsHtml =
          '<button type="button" class="row-btn download-btn" data-action="download-file" data-id="' + item.id + '">&#11015; Download</button>' +
          '<button type="button" class="row-btn premium-btn" data-action="toggle-premium" data-id="' + item.id + '">' + (isPremium ? '&#9733; Premium' : '&#9734; Make Premium') + '</button>' +
          '<button type="button" class="row-btn" data-action="archive" data-id="' + item.id + '">&#128451; Archive</button>' +
          '<button type="button" class="row-btn delete-btn" data-action="delete" data-id="' + item.id + '">&#128465; Delete</button>';
      }

      const premiumBadge = isPremium ? ' <span class="premium-badge">&#9733; Premium</span>' : '';

      return (
        '<tr>' +
          '<td>' + num + '</td>' +
          '<td class="file-name-cell" title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + premiumBadge + '</td>' +
          '<td>' + escapeHtml(item.category || 'Files') + '</td>' +
          '<td>' + formatBytes(item.size_bytes) + '</td>' +
          '<td>' + formatDateTime(item.upload_date, item.upload_time) + '</td>' +
          '<td class="file-actions">' + actionsHtml + '</td>' +
        '</tr>'
      );
    }).join('');

    listEl.innerHTML =
      '<div class="files-table-wrap">' +
        '<table class="files-table">' +
          '<thead>' +
            '<tr>' +
              '<th>#</th><th>Name</th><th>Category</th><th>Size</th><th>Date &amp; Time</th><th>Actions</th>' +
            '</tr>' +
          '</thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>';

    listEl.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.getAttribute('data-action');
        const id = parseInt(btn.getAttribute('data-id'), 10);
        const item = findItemById(id);

        if (action === 'download-file') handleDownloadFile(id);
        else if (action === 'download-folder') handleDownloadFolder(id);
        else if (action === 'download-zip') handleDownloadZip(id);
        else if (action === 'app-download') {
          if (item && window.NexoraApps) window.NexoraApps.requestDownload(item);
        } else if (action === 'app-dl-folder') {
          if (item && window.NexoraApps) window.NexoraApps.requestDownload(item, 'folder');
        } else if (action === 'app-dl-zip') {
          if (item && window.NexoraApps) window.NexoraApps.requestDownload(item, 'zip');
        } else if (action === 'toggle-premium') {
          handleTogglePremium(item);
        } else if (action === 'archive') handleArchive(id);
        else if (action === 'delete') handleDelete(id);
      });
    });
  }

  async function loadUploads() {
    try {
      const res = await window.nexora.files.listUploads();
      if (res && res.success) renderItems(res.items);
    } catch (err) {
      console.error('loadUploads failed:', err);
    }
  }

  async function handleFileUpload() {
    if (!window.nexora || !window.nexora.files) return showToast('File API not ready.');
    uploadBtn.disabled = true;
    const original = uploadBtn.innerHTML;
    uploadBtn.innerHTML = '&#9203; Uploading...';

    try {
      const res = await window.nexora.files.pickAndUpload();
      if (res && res.success) {
        const count = res.items ? res.items.length : 0;
        showToast('Uploaded ' + count + ' file' + (count === 1 ? '' : 's'));
        await loadUploads();
      } else if (res && res.error && res.error !== 'Cancelled') {
        showToast(res.error);
      }
    } catch (err) {
      console.error('file upload failed:', err);
      showToast('Upload failed');
    } finally {
      uploadBtn.disabled = false;
      uploadBtn.innerHTML = original;
    }
  }

  async function handleFolderUpload() {
    if (!window.nexora || !window.nexora.folders) return showToast('Folder API not ready.');
    folderUploadBtn.disabled = true;
    const original = folderUploadBtn.innerHTML;
    folderUploadBtn.innerHTML = '&#9203; Uploading...';

    try {
      const res = await window.nexora.folders.pickAndUploadFolders();
      if (res && res.success) {
        const count = res.items ? res.items.length : 0;
        showToast('Uploaded ' + count + ' folder' + (count === 1 ? '' : 's'));
        if (res.errors && res.errors.length > 0) console.warn('Some folders failed:', res.errors);
        await loadUploads();
      } else if (res && res.error && res.error !== 'Cancelled') {
        showToast(res.error);
      }
    } catch (err) {
      console.error('folder upload failed:', err);
      showToast('Folder upload failed');
    } finally {
      folderUploadBtn.disabled = false;
      folderUploadBtn.innerHTML = original;
    }
  }

  async function handleZipUpload() {
    if (!window.nexora || !window.nexora.folders) return showToast('Folder API not ready.');
    zipUploadBtn.disabled = true;
    const original = zipUploadBtn.innerHTML;
    zipUploadBtn.innerHTML = '&#9203; Extracting...';

    try {
      const res = await window.nexora.folders.pickAndUploadZip();
      if (res && res.success) {
        showToast('ZIP uploaded as folder');
        await loadUploads();
      } else if (res && res.error && res.error !== 'Cancelled') {
        showToast(res.error);
      }
    } catch (err) {
      console.error('zip upload failed:', err);
      showToast('ZIP upload failed');
    } finally {
      zipUploadBtn.disabled = false;
      zipUploadBtn.innerHTML = original;
    }
  }

  async function handleDownloadFile(itemId) {
    try {
      const res = await window.nexora.files.download(itemId);
      if (res && res.success) showToast('Saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      console.error('file download failed:', err);
      showToast('Download failed');
    }
  }

  async function handleDownloadFolder(itemId) {
    try {
      const res = await window.nexora.folders.downloadAsFolder(itemId);
      if (res && res.success) showToast('Folder saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      console.error('folder download failed:', err);
      showToast('Folder download failed');
    }
  }

  async function handleDownloadZip(itemId) {
    try {
      const res = await window.nexora.folders.downloadAsZip(itemId);
      if (res && res.success) showToast('ZIP saved to ' + res.destination);
      else if (res && res.error && res.error !== 'Cancelled') showToast(res.error);
    } catch (err) {
      console.error('zip download failed:', err);
      showToast('ZIP download failed');
    }
  }

  async function handleTogglePremium(item) {
    if (!item) return;
    const newValue = !(Number(item.is_premium) === 1);
    try {
      const res = await window.nexora.files.setPremium(item.id, newValue);
      if (res && res.success) {
        showToast(newValue ? 'Marked as Premium (exclusive)' : 'Removed Premium status');
        await loadUploads();
      } else {
        showToast((res && res.error) || 'Failed to update premium status');
      }
    } catch (err) {
      console.error('toggle premium failed:', err);
      showToast('Failed to update premium status');
    }
  }

  async function handleArchive(itemId) {
    try {
      const res = await window.nexora.archive.archiveItem(itemId);
      if (res && res.success) {
        showToast('Moved to Archive');
        await loadUploads();
      } else {
        showToast((res && res.error) || 'Archive failed');
      }
    } catch (err) {
      console.error('archive failed:', err);
      showToast('Archive failed');
    }
  }

  async function handleDelete(itemId) {
    if (!confirm('Delete this upload permanently? This cannot be undone.')) return;
    try {
      const res = await window.nexora.files.delete(itemId);
      if (res && res.success) {
        showToast('Deleted');
        await loadUploads();
      } else {
        showToast((res && res.error) || 'Delete failed');
      }
    } catch (err) {
      console.error('delete failed:', err);
      showToast('Delete failed');
    }
  }

  if (uploadBtn) uploadBtn.addEventListener('click', handleFileUpload);
  if (folderUploadBtn) folderUploadBtn.addEventListener('click', handleFolderUpload);
  if (zipUploadBtn) zipUploadBtn.addEventListener('click', handleZipUpload);
  if (refreshBtn) refreshBtn.addEventListener('click', loadUploads);

  window.addEventListener('nexora:uploads-changed', function () {
    loadUploads();
  });

  window.NexoraFiles = { reload: loadUploads };

  const uploadsPanel = document.getElementById('settings-panel-uploads');
  if (uploadsPanel) {
    const observer = new MutationObserver(function () {
      if (uploadsPanel.classList.contains('active')) loadUploads();
    });
    observer.observe(uploadsPanel, { attributes: true, attributeFilter: ['class'] });
  }

  const viewSettings = document.getElementById('view-settings');
  if (viewSettings) {
    const observer2 = new MutationObserver(function () {
      if (viewSettings.classList.contains('active')) {
        const up = document.getElementById('settings-panel-uploads');
        if (up && up.classList.contains('active')) loadUploads();
      }
    });
    observer2.observe(viewSettings, { attributes: true, attributeFilter: ['class'] });
  }

  loadUploads();
})();
