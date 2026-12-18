(function () {
  const uploadBtn = document.getElementById('app-upload-btn');

  const uploadModal = document.getElementById('app-upload-modal');
  const uploadError = document.getElementById('app-upload-error');
  const uploadCategory = document.getElementById('app-upload-category');
  const uploadType = document.getElementById('app-upload-type');
  const uploadName = document.getElementById('app-upload-name');
  const uploadVersion = document.getElementById('app-upload-version');
  const uploadDeveloper = document.getElementById('app-upload-developer');
  const uploadDescription = document.getElementById('app-upload-description');
  const uploadOs = document.getElementById('app-upload-os');
  const uploadCancel = document.getElementById('app-upload-cancel');
  const uploadSubmit = document.getElementById('app-upload-submit');

  const detailsModal = document.getElementById('app-details-modal');
  const detailsError = document.getElementById('app-details-error');
  const detailsItemId = document.getElementById('app-details-item-id');
  const detailsName = document.getElementById('app-details-name');
  const detailsVersion = document.getElementById('app-details-version');
  const detailsDeveloper = document.getElementById('app-details-developer');
  const detailsDescription = document.getElementById('app-details-description');
  const detailsOs = document.getElementById('app-details-os');
  const detailsType = document.getElementById('app-details-type');
  const detailsMeta = document.getElementById('app-details-meta');
  const detailsClose = document.getElementById('app-details-close');
  const detailsSave = document.getElementById('app-details-save');
  const detailsDownload = document.getElementById('app-details-download');

  const warningModal = document.getElementById('app-download-warning-modal');
  const warningText = document.getElementById('app-download-warning-text');
  const warningCancel = document.getElementById('app-warning-cancel');
  const warningFolderBtn = document.getElementById('app-warning-folder-btn');
  const warningZipBtn = document.getElementById('app-warning-zip-btn');
  const warningFileBtn = document.getElementById('app-warning-file-btn');

  const completeModal = document.getElementById('download-complete-modal');
  const completePath = document.getElementById('download-complete-path');
  const completeShowBtn = document.getElementById('download-complete-show-btn');
  const completeOpenBtn = document.getElementById('download-complete-open-btn');
  const completeCloseBtn = document.getElementById('download-complete-close-btn');

  let currentDetailsItem = null;
  let pendingItem = null;
  let pendingMode = null;
  let lastDownloadedPath = null;
  let lastDownloadedIsFolder = false;
  let lastDownloadedIsExecutable = false;

  const EXECUTABLE_EXTS = ['exe','msi','bat','cmd','com','scr','ps1','app','dmg','sh'];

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
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return dateStr;
    const y = parts[0], m = parts[1], d = parts[2];
    const month = MONTHS[parseInt(m, 10) - 1] || m;
    const time = timeStr ? String(timeStr).slice(0, 5) : '';
    return d + ' ' + month + ' ' + y + (time ? ', ' + time : '');
  }

  function extensionOf(name) {
    const s = String(name || '');
    const idx = s.lastIndexOf('.');
    if (idx === -1) return '';
    return s.slice(idx + 1).toLowerCase();
  }

  function showModalError(el, msg) {
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('show', !!msg);
  }

  /* ---------------- UPLOAD APP/GAME ---------------- */
  function openUploadModal() {
    showModalError(uploadError, '');
    if (uploadCategory) uploadCategory.value = 'Apps';
    if (uploadType) uploadType.value = 'Portable';
    if (uploadName) uploadName.value = '';
    if (uploadVersion) uploadVersion.value = '';
    if (uploadDeveloper) uploadDeveloper.value = '';
    if (uploadDescription) uploadDescription.value = '';
    if (uploadOs) uploadOs.value = '';
    uploadModal.classList.add('open');
  }

  if (uploadBtn) uploadBtn.addEventListener('click', openUploadModal);
  if (uploadCancel) uploadCancel.addEventListener('click', function () {
    uploadModal.classList.remove('open');
  });

  if (uploadSubmit) {
    uploadSubmit.addEventListener('click', async function () {
      showModalError(uploadError, '');
      const payload = {
        category: uploadCategory ? uploadCategory.value : 'Apps',
        appType: uploadType ? uploadType.value : 'Portable',
        name: uploadName ? uploadName.value : '',
        version: uploadVersion ? uploadVersion.value : '',
        developer: uploadDeveloper ? uploadDeveloper.value : '',
        description: uploadDescription ? uploadDescription.value : '',
        supportedOs: uploadOs ? uploadOs.value : ''
      };

      const originalText = uploadSubmit.textContent;
      uploadSubmit.disabled = true;
      uploadSubmit.textContent = 'Waiting for selection...';

      try {
        const res = await window.nexora.apps.pickAndUpload(payload);
        if (res && res.success) {
          const count = res.items ? res.items.length : 0;
          uploadModal.classList.remove('open');
          showToast('Uploaded ' + count + ' ' + (payload.category === 'Games' ? 'game' : 'app') + (count === 1 ? '' : 's'));
          window.dispatchEvent(new CustomEvent('nexora:uploads-changed'));
        } else if (res && res.error && res.error !== 'Cancelled') {
          showModalError(uploadError, res.error);
        }
      } catch (err) {
        console.error('app upload failed:', err);
        showModalError(uploadError, 'Unexpected upload error.');
      } finally {
        uploadSubmit.disabled = false;
        uploadSubmit.textContent = originalText;
      }
    });
  }

  /* ---------------- DETAILS ---------------- */
  async function openDetails(item) {
    try {
      const res = await window.nexora.apps.getDetails(item.id);
      if (!res || !res.success) {
        showToast((res && res.error) || 'Failed to load details');
        return;
      }
      const it = res.item;
      currentDetailsItem = it;

      if (detailsItemId) detailsItemId.value = it.id;
      if (detailsName) detailsName.value = it.name || '';
      if (detailsVersion) detailsVersion.value = it.version || '';
      if (detailsDeveloper) detailsDeveloper.value = it.developer || '';
      if (detailsDescription) detailsDescription.value = it.description || '';
      if (detailsOs) detailsOs.value = it.supported_os || '';

      if (detailsType) {
        if (it.app_type === 'Folder-based') {
          detailsType.innerHTML = '<option value="Folder-based">Folder-based</option>';
          detailsType.value = 'Folder-based';
          detailsType.disabled = true;
        } else {
          detailsType.disabled = false;
          detailsType.innerHTML =
            '<option value="Installer">Installer (.exe / .msi)</option>' +
            '<option value="Portable">Portable (.exe)</option>' +
            '<option value="Package">Package (.zip / .rar / .7z)</option>';
          detailsType.value = it.app_type || 'Portable';
        }
      }

      if (detailsMeta) {
        detailsMeta.textContent =
          'Category: ' + (it.category || 'Apps') +
          ' · Size: ' + formatBytes(it.size_bytes) +
          ' · Uploaded: ' + formatDateTime(it.upload_date, it.upload_time);
      }

      showModalError(detailsError, '');
      detailsModal.classList.add('open');
    } catch (err) {
      console.error('openDetails failed:', err);
      showToast('Failed to load details');
    }
  }

  if (detailsClose) detailsClose.addEventListener('click', function () {
    detailsModal.classList.remove('open');
  });

  if (detailsSave) {
    detailsSave.addEventListener('click', async function () {
      if (!currentDetailsItem) return;
      showModalError(detailsError, '');
      const metadata = {
        name: detailsName ? detailsName.value : '',
        version: detailsVersion ? detailsVersion.value : '',
        developer: detailsDeveloper ? detailsDeveloper.value : '',
        description: detailsDescription ? detailsDescription.value : '',
        supported_os: detailsOs ? detailsOs.value : ''
      };
      if (detailsType && !detailsType.disabled) {
        metadata.app_type = detailsType.value;
      }

      detailsSave.disabled = true;
      try {
        const res = await window.nexora.apps.updateMetadata(currentDetailsItem.id, metadata);
        if (res && res.success) {
          showToast('Details updated');
          currentDetailsItem = res.item || currentDetailsItem;
          detailsModal.classList.remove('open');
          if (window.NexoraApps && typeof window.NexoraApps.onUpdated === 'function') {
            window.NexoraApps.onUpdated();
          }
        } else {
          showModalError(detailsError, (res && res.error) || 'Failed to update details.');
        }
      } catch (err) {
        console.error('updateMetadata failed:', err);
        showModalError(detailsError, 'Unexpected error.');
      } finally {
        detailsSave.disabled = false;
      }
    });
  }

  if (detailsDownload) {
    detailsDownload.addEventListener('click', function () {
      if (!currentDetailsItem) return;
      const item = currentDetailsItem;
      detailsModal.classList.remove('open');
      requestDownload(item);
    });
  }

  /* ---------------- DOWNLOAD WARNING ---------------- */
  function showWarningModalFor(item, mode) {
    pendingItem = item;
    pendingMode = mode || null;

    const isFolderBased = item.app_type === 'Folder-based';

    if (warningFolderBtn) warningFolderBtn.style.display = 'none';
    if (warningZipBtn) warningZipBtn.style.display = 'none';
    if (warningFileBtn) warningFileBtn.style.display = 'none';

    if (isFolderBased) {
      if (pendingMode === 'folder') {
        if (warningFolderBtn) warningFolderBtn.style.display = 'inline-flex';
      } else if (pendingMode === 'zip') {
        if (warningZipBtn) warningZipBtn.style.display = 'inline-flex';
      } else {
        if (warningFolderBtn) warningFolderBtn.style.display = 'inline-flex';
        if (warningZipBtn) warningZipBtn.style.display = 'inline-flex';
      }
      if (warningText) {
        warningText.textContent = 'This is a folder-based application or game. NEXORA will NEVER run it automatically. Choose Download as ZIP or Download as Folder. You must explicitly open/install it yourself later.';
      }
    } else {
      if (warningFileBtn) warningFileBtn.style.display = 'inline-flex';
      if (warningText) {
        warningText.textContent = 'This is an application or game package. NEXORA will NEVER run it automatically. Downloading only copies the file to your chosen location. You must explicitly open/install it yourself later.';
      }
    }

    warningModal.classList.add('open');
  }

  function requestDownload(item, mode) {
    if (!item) return;
    if (item.app_type === 'Folder-based' && !mode) {
      showWarningModalFor(item, null);
    } else {
      showWarningModalFor(item, mode || 'file');
    }
  }

  if (warningCancel) warningCancel.addEventListener('click', function () {
    warningModal.classList.remove('open');
    pendingItem = null;
    pendingMode = null;
  });

  async function doDownload(mode) {
    if (!pendingItem) return;
    const item = pendingItem;
    warningModal.classList.remove('open');
    pendingItem = null;
    pendingMode = null;

    try {
      const res = await window.nexora.apps.download(item.id, mode);
      if (res && res.success) {
        const dest = res.destination || '';
        const isFolderMode = mode === 'folder';
        const ext = extensionOf(dest || item.name || '');
        const isExecutable = !isFolderMode && EXECUTABLE_EXTS.includes(ext);
        showDownloadComplete(dest, isFolderMode, isExecutable);
      } else if (res && res.error && res.error !== 'Cancelled') {
        showToast(res.error);
      }
    } catch (err) {
      console.error('app download failed:', err);
      showToast('Download failed');
    }
  }

  if (warningFolderBtn) warningFolderBtn.addEventListener('click', function () { doDownload('folder'); });
  if (warningZipBtn) warningZipBtn.addEventListener('click', function () { doDownload('zip'); });
  if (warningFileBtn) warningFileBtn.addEventListener('click', function () { doDownload('file'); });

  /* ---------------- DOWNLOAD COMPLETE ---------------- */
  function showDownloadComplete(destination, isFolder, isExecutable) {
    lastDownloadedPath = destination;
    lastDownloadedIsFolder = isFolder;
    lastDownloadedIsExecutable = isExecutable;

    if (completePath) completePath.textContent = destination;
    if (completeOpenBtn) {
      completeOpenBtn.style.display = isExecutable ? 'inline-flex' : 'none';
    }
    completeModal.classList.add('open');
  }

  if (completeCloseBtn) completeCloseBtn.addEventListener('click', function () {
    completeModal.classList.remove('open');
  });

  if (completeShowBtn) {
    completeShowBtn.addEventListener('click', async function () {
      if (!lastDownloadedPath) return;
      try {
        await window.nexora.shell.showItemInFolder(lastDownloadedPath);
      } catch (err) {
        showToast('Could not open folder');
      }
    });
  }

  if (completeOpenBtn) {
    completeOpenBtn.addEventListener('click', async function () {
      if (!lastDownloadedPath) return;
      const ok = window.confirm('This will execute the downloaded file. Are you sure you want to run/open it?');
      if (!ok) return;
      try {
        const res = await window.nexora.shell.openPath(lastDownloadedPath);
        if (!res || !res.success) {
          showToast('Could not open file' + (res && res.error ? ': ' + res.error : ''));
        } else {
          completeModal.classList.remove('open');
        }
      } catch (err) {
        showToast('Could not open file');
      }
    });
  }

  /* ---------------- PUBLIC API ---------------- */
  window.NexoraApps = {
    openDetails: openDetails,
    requestDownload: requestDownload,
    onUpdated: null
  };
})();
