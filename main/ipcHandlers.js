const { ipcMain, dialog, BrowserWindow, app, shell } = require('electron');
const path = require('path');
const userService = require('../services/userService');
const fileService = require('../services/fileService');
const folderService = require('../services/folderService');
const credentialService = require('../services/credentialService');
const searchService = require('../services/searchService');
const subscriptionService = require('../services/subscriptionService');
const archiveService = require('../services/archiveService');
const appService = require('../services/appService');

let currentUser = null;

function getMainWindow() {
  const wins = BrowserWindow.getAllWindows();
  return wins.length > 0 ? wins[0] : undefined;
}

function registerIpcHandlers() {
  /* AUTH */
  ipcMain.handle('auth:signup', async (event, payload) => {
    try {
      const res = await userService.createUser(payload);
      if (res.success) currentUser = res.user;
      return res;
    } catch (err) {
      console.error('[auth:signup]', err);
      return { success: false, error: 'Unexpected error during sign up.' };
    }
  });

  ipcMain.handle('auth:login', async (event, payload) => {
    try {
      const res = await userService.loginUser(payload);
      if (res.success) currentUser = res.user;
      return res;
    } catch (err) {
      console.error('[auth:login]', err);
      return { success: false, error: 'Unexpected error during login.' };
    }
  });

  ipcMain.handle('auth:logout', async () => {
    currentUser = null;
    return { success: true };
  });

  ipcMain.handle('auth:getSession', async () => {
    return { success: true, user: currentUser };
  });
  ipcMain.handle('auth:deleteAccount', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    const userToDelete = currentUser;
    try {
      const res = userService.deleteUserAccount(userToDelete.id);
      if (res && res.success) {
        try {
          credentialService.deleteCredential(userToDelete.name);
        } catch (credErr) {
          console.warn('[auth:deleteAccount] credential cleanup failed:', credErr);
        }
        currentUser = null;
        return { success: true };
      }
      return res || { success: false, error: 'Failed to delete account.' };
    } catch (err) {
      console.error('[auth:deleteAccount]', err);
      return { success: false, error: 'Failed to delete account.' };
    }
  });

  /* FILES */
  ipcMain.handle('file:pickAndUpload', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    const win = getMainWindow();
    const dialogRes = await dialog.showOpenDialog(win, {
      title: 'Choose file(s) to upload',
      properties: ['openFile', 'multiSelections']
    });
    if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
      return { success: false, error: 'Cancelled' };
    }
    try {
      const { created, errors } = fileService.uploadFiles(currentUser.id, dialogRes.filePaths);
      return { success: true, items: created, errors };
    } catch (err) {
      console.error('[file:pickAndUpload]', err);
      return { success: false, error: 'Upload failed: ' + err.message };
    }
  });

  ipcMain.handle('file:listUploads', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, items: fileService.listUserUploads(currentUser.id) };
    } catch (err) {
      console.error('[file:listUploads]', err);
      return { success: false, error: 'Failed to load uploads.' };
    }
  });

  ipcMain.handle('file:download', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = fileService.getItemById(itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.archive_status === 1) return { success: false, error: 'Archived item cannot be downloaded here.' };
      if (item.visibility !== 'public') return { success: false, error: 'Item is private.' };
      if (Number(item.is_premium) === 1 && item.user_id !== currentUser.id && !subscriptionService.isPremium(currentUser.id)) {
        return { success: false, error: 'Premium subscription required.' };
      }
      if (item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based') {
        return { success: false, error: 'Use folder or ZIP download for this item.' };
      }
      const downloadsDir = app.getPath('downloads');
      const defaultPath = path.join(downloadsDir, item.name);
      const win = getMainWindow();
      const saveRes = await dialog.showSaveDialog(win, { title: 'Save file as', defaultPath });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return fileService.downloadItem(currentUser.id, itemId, saveRes.filePath);
    } catch (err) {
      console.error('[file:download]', err);
      return { success: false, error: 'Download failed: ' + err.message };
    }
  });

  ipcMain.handle('file:delete', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = fileService.getItemById(itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based') {
        return folderService.deleteFolderItem(currentUser.id, itemId);
      }
      return fileService.deleteItem(currentUser.id, itemId);
    } catch (err) {
      console.error('[file:delete]', err);
      return { success: false, error: 'Delete failed.' };
    }
  });

  ipcMain.handle('file:listDownloads', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, items: fileService.listUserDownloads(currentUser.id) };
    } catch (err) {
      console.error('[file:listDownloads]', err);
      return { success: false, error: 'Failed to load downloads.' };
    }
  });

  ipcMain.handle('file:setPremium', async (event, itemId, isPremiumFlag) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return fileService.setPremium(currentUser.id, itemId, !!isPremiumFlag);
    } catch (err) {
      console.error('[file:setPremium]', err);
      return { success: false, error: 'Failed to update premium status.' };
    }
  });

  /* FOLDERS */
  ipcMain.handle('folder:pickAndUploadFolders', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    const win = getMainWindow();
    const dialogRes = await dialog.showOpenDialog(win, {
      title: 'Choose folder(s) to upload',
      properties: ['openDirectory', 'multiSelections']
    });
    if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
      return { success: false, error: 'Cancelled' };
    }
    const created = [];
    const errors = [];
    for (const folderPath of dialogRes.filePaths) {
      try {
        const result = folderService.importFolder(currentUser.id, folderPath);
        created.push(result.item);
      } catch (err) {
        console.error('[folder:pickAndUploadFolders]', folderPath, err);
        errors.push({ path: folderPath, error: err.message });
      }
    }
    return { success: true, items: created, errors };
  });

  ipcMain.handle('folder:pickAndUploadZip', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    const win = getMainWindow();
    const dialogRes = await dialog.showOpenDialog(win, {
      title: 'Choose a ZIP archive to upload as folder',
      properties: ['openFile'],
      filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
    });
    if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
      return { success: false, error: 'Cancelled' };
    }
    try {
      const result = folderService.importZipAsFolder(currentUser.id, dialogRes.filePaths[0]);
      return { success: true, items: [result.item] };
    } catch (err) {
      console.error('[folder:pickAndUploadZip]', err);
      return { success: false, error: 'ZIP upload failed: ' + err.message };
    }
  });

  ipcMain.handle('folder:downloadAsFolder', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    const win = getMainWindow();
    const dialogRes = await dialog.showOpenDialog(win, {
      title: 'Choose destination folder',
      properties: ['openDirectory']
    });
    if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
      return { success: false, error: 'Cancelled' };
    }
    try {
      return folderService.downloadFolderAsFolder(currentUser.id, itemId, dialogRes.filePaths[0]);
    } catch (err) {
      console.error('[folder:downloadAsFolder]', err);
      return { success: false, error: 'Folder download failed: ' + err.message };
    }
  });

  ipcMain.handle('folder:downloadAsZip', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = fileService.getItemById(itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      const downloadsDir = app.getPath('downloads');
      const safeName = (item.name || 'Folder').replace(/[<>:"/\\|?*]/g, '_');
      const defaultPath = path.join(downloadsDir, safeName + '.zip');
      const win = getMainWindow();
      const saveRes = await dialog.showSaveDialog(win, {
        title: 'Save folder as ZIP',
        defaultPath,
        filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
      });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return folderService.downloadFolderAsZip(currentUser.id, itemId, saveRes.filePath);
    } catch (err) {
      console.error('[folder:downloadAsZip]', err);
      return { success: false, error: 'ZIP download failed: ' + err.message };
    }
  });

  ipcMain.handle('folder:downloadByIdAsFolder', async (event, folderId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const folder = folderService.getFolderByIdRaw(folderId);
      if (!folder) return { success: false, error: 'Folder not found.' };
      if (folder.archive_status === 1) return { success: false, error: 'Folder is archived.' };
      if (folder.visibility !== 'public') return { success: false, error: 'Folder is private.' };
      if (Number(folder.is_premium) === 1 && folder.user_id !== currentUser.id && !subscriptionService.isPremium(currentUser.id)) {
        return { success: false, error: 'Premium subscription required.' };
      }
      const win = getMainWindow();
      const dialogRes = await dialog.showOpenDialog(win, {
        title: 'Choose destination folder',
        properties: ['openDirectory']
      });
      if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
        return { success: false, error: 'Cancelled' };
      }
      return folderService.downloadFolderByIdAsFolder(currentUser.id, folderId, dialogRes.filePaths[0], 'Folders');
    } catch (err) {
      console.error('[folder:downloadByIdAsFolder]', err);
      return { success: false, error: 'Folder download failed: ' + err.message };
    }
  });

  ipcMain.handle('folder:downloadByIdAsZip', async (event, folderId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const folder = folderService.getFolderByIdRaw(folderId);
      if (!folder) return { success: false, error: 'Folder not found.' };
      if (folder.archive_status === 1) return { success: false, error: 'Folder is archived.' };
      if (folder.visibility !== 'public') return { success: false, error: 'Folder is private.' };
      if (Number(folder.is_premium) === 1 && folder.user_id !== currentUser.id && !subscriptionService.isPremium(currentUser.id)) {
        return { success: false, error: 'Premium subscription required.' };
      }
      const downloadsDir = app.getPath('downloads');
      const safeName = (folder.name || 'Folder').replace(/[<>:"/\\|?*]/g, '_');
      const defaultPath = path.join(downloadsDir, safeName + '.zip');
      const win = getMainWindow();
      const saveRes = await dialog.showSaveDialog(win, {
        title: 'Save folder as ZIP',
        defaultPath,
        filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
      });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return folderService.downloadFolderByIdAsZip(currentUser.id, folderId, saveRes.filePath, 'Folders');
    } catch (err) {
      console.error('[folder:downloadByIdAsZip]', err);
      return { success: false, error: 'ZIP download failed: ' + err.message };
    }
  });

  /* CREDENTIALS */
  ipcMain.handle('credentials:list', async () => {
    try {
      return { success: true, items: credentialService.listSaved() };
    } catch (err) {
      console.error('[credentials:list]', err);
      return { success: false, error: 'Failed to load saved credentials.' };
    }
  });

  ipcMain.handle('credentials:save', async (event, payload) => {
    try {
      return credentialService.saveCredential(payload?.name, payload?.password);
    } catch (err) {
      console.error('[credentials:save]', err);
      return { success: false, error: 'Failed to save credential.' };
    }
  });

  ipcMain.handle('credentials:delete', async (event, name) => {
    try {
      return credentialService.deleteCredential(name);
    } catch (err) {
      console.error('[credentials:delete]', err);
      return { success: false, error: 'Failed to delete credential.' };
    }
  });

  /* SEARCH */
  ipcMain.handle('search:portal', async (event, portalType) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return searchService.getPortalData(currentUser.id, portalType);
    } catch (err) {
      console.error('[search:portal]', err);
      return { success: false, error: 'Failed to load portal.' };
    }
  });

  ipcMain.handle('search:folderChildren', async (event, folderId, portalType) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return searchService.listFolderChildren(currentUser.id, folderId, portalType);
    } catch (err) {
      console.error('[search:folderChildren]', err);
      return { success: false, error: 'Failed to load folder.' };
    }
  });

  /* SETTINGS */
  ipcMain.handle('settings:getProfile', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const user = userService.getUserById(currentUser.id);
      if (!user) return { success: false, error: 'User not found.' };
      return { success: true, user };
    } catch (err) {
      console.error('[settings:getProfile]', err);
      return { success: false, error: 'Failed to load profile.' };
    }
  });

  ipcMain.handle('settings:changePassword', async (event, payload) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const res = userService.changePassword(currentUser.id, payload);
      if (res && res.success) {
        try {
          const saved = credentialService.listSaved();
          const existing = saved.find((c) => String(c.name).toLowerCase() === String(currentUser.name).toLowerCase());
          if (existing && payload && payload.newPassword) {
            credentialService.saveCredential(currentUser.name, payload.newPassword);
          }
        } catch (credErr) {
          console.warn('[settings:changePassword] credential sync failed:', credErr);
        }
      }
      return res;
    } catch (err) {
      console.error('[settings:changePassword]', err);
      return { success: false, error: 'Failed to change password.' };
    }
  });

  ipcMain.handle('settings:getPurchases', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return {
        success: true,
        perks: subscriptionService.getPerks(),
        purchases: subscriptionService.listPurchases(currentUser.id),
        subscriptionStatus: subscriptionService.getSubscriptionStatus(currentUser.id)
      };
    } catch (err) {
      console.error('[settings:getPurchases]', err);
      return { success: false, error: 'Failed to load purchases.' };
    }
  });

  /* SUBSCRIPTION */
  ipcMain.handle('subscription:status', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, status: subscriptionService.getSubscriptionStatus(currentUser.id) };
    } catch (err) {
      console.error('[subscription:status]', err);
      return { success: false, error: 'Failed to load subscription status.' };
    }
  });

  ipcMain.handle('subscription:purchase', async (event, planKey) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return subscriptionService.purchasePlan(currentUser.id, planKey);
    } catch (err) {
      console.error('[subscription:purchase]', err);
      return { success: false, error: 'Purchase failed.' };
    }
  });

  ipcMain.handle('subscription:cancel', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return subscriptionService.cancelSubscription(currentUser.id);
    } catch (err) {
      console.error('[subscription:cancel]', err);
      return { success: false, error: 'Cancel failed.' };
    }
  });

  /* ARCHIVE */
  ipcMain.handle('archive:status', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, isSet: archiveService.getArchiveStatus(currentUser.id).isSet };
    } catch (err) {
      console.error('[archive:status]', err);
      return { success: false, error: 'Failed to load archive status.' };
    }
  });

  ipcMain.handle('archive:setPassword', async (event, payload) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.setArchivePassword(currentUser.id, payload);
    } catch (err) {
      console.error('[archive:setPassword]', err);
      return { success: false, error: 'Failed to set archive password.' };
    }
  });

  ipcMain.handle('archive:changePassword', async (event, payload) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.changeArchivePassword(currentUser.id, payload);
    } catch (err) {
      console.error('[archive:changePassword]', err);
      return { success: false, error: 'Failed to change archive password.' };
    }
  });

  ipcMain.handle('archive:pickAndUpload', async (event, category) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      if (category === 'Folders') {
        const win = getMainWindow();
        const dialogRes = await dialog.showOpenDialog(win, {
          title: 'Choose folder(s) to archive',
          properties: ['openDirectory', 'multiSelections']
        });
        if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
          return { success: false, error: 'Cancelled' };
        }
        const created = [];
        const errors = [];
        for (const folderPath of dialogRes.filePaths) {
          try {
            created.push(archiveService.importFolderToArchive(currentUser.id, folderPath));
          } catch (err) {
            errors.push({ path: folderPath, error: err.message });
          }
        }
        return { success: true, items: created, errors };
      }

      if (category === 'ZIP Folders') {
        const win = getMainWindow();
        const dialogRes = await dialog.showOpenDialog(win, {
          title: 'Choose a ZIP archive to archive',
          properties: ['openFile'],
          filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
        });
        if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
          return { success: false, error: 'Cancelled' };
        }
        const item = archiveService.importZipToArchive(currentUser.id, dialogRes.filePaths[0]);
        return { success: true, items: [item], errors: [] };
      }

      const allowed = archiveService.getAllowedExtensionsForCategory(category);
      const win = getMainWindow();
      const dialogOptions = {
        title: 'Choose ' + category + ' file(s) to archive',
        properties: ['openFile', 'multiSelections']
      };
      if (allowed && allowed.length > 0) {
        dialogOptions.filters = [{ name: category + ' files', extensions: allowed }];
      }
      const dialogRes = await dialog.showOpenDialog(win, dialogOptions);
      if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
        return { success: false, error: 'Cancelled' };
      }

      const { created, errors } = archiveService.uploadFilesToArchive(currentUser.id, category, dialogRes.filePaths);
      return { success: true, items: created, errors };
    } catch (err) {
      console.error('[archive:pickAndUpload]', err);
      return { success: false, error: 'Archive upload failed: ' + err.message };
    }
  });

  ipcMain.handle('archive:listCategory', async (event, category) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, items: archiveService.listArchiveCategory(currentUser.id, category) };
    } catch (err) {
      console.error('[archive:listCategory]', err);
      return { success: false, error: 'Failed to load archive category.' };
    }
  });

  ipcMain.handle('archive:counts', async () => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return { success: true, counts: archiveService.getCategoryCounts(currentUser.id) };
    } catch (err) {
      console.error('[archive:counts]', err);
      return { success: false, error: 'Failed to load archive counts.' };
    }
  });

  ipcMain.handle('archive:archiveItem', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.archiveItem(currentUser.id, itemId);
    } catch (err) {
      console.error('[archive:archiveItem]', err);
      return { success: false, error: 'Failed to archive item.' };
    }
  });

  ipcMain.handle('archive:unarchiveItem', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.unarchiveItem(currentUser.id, itemId);
    } catch (err) {
      console.error('[archive:unarchiveItem]', err);
      return { success: false, error: 'Failed to unarchive item.' };
    }
  });

  ipcMain.handle('archive:lockItem', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.lockItem(currentUser.id, itemId);
    } catch (err) {
      console.error('[archive:lockItem]', err);
      return { success: false, error: 'Failed to lock item.' };
    }
  });

  ipcMain.handle('archive:unlockItem', async (event, itemId, password) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return archiveService.unlockItem(currentUser.id, itemId, password);
    } catch (err) {
      console.error('[archive:unlockItem]', err);
      return { success: false, error: 'Failed to unlock item.' };
    }
  });

  ipcMain.handle('archive:deleteItem', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = archiveService.getItemForUser(currentUser.id, itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based') {
        return folderService.deleteFolderItem(currentUser.id, itemId);
      }
      return fileService.deleteItem(currentUser.id, itemId);
    } catch (err) {
      console.error('[archive:deleteItem]', err);
      return { success: false, error: 'Delete failed.' };
    }
  });

  ipcMain.handle('archive:downloadFile', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = archiveService.getItemForUser(currentUser.id, itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.lock_status === 1) return { success: false, error: 'Item is locked. Unlock it first.' };
      if (item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based') {
        return { success: false, error: 'Use folder or ZIP download for this item.' };
      }
      const downloadsDir = app.getPath('downloads');
      const defaultPath = path.join(downloadsDir, item.name);
      const win = getMainWindow();
      const saveRes = await dialog.showSaveDialog(win, { title: 'Save file as', defaultPath });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return fileService.downloadItem(currentUser.id, itemId, saveRes.filePath);
    } catch (err) {
      console.error('[archive:downloadFile]', err);
      return { success: false, error: 'Download failed: ' + err.message };
    }
  });

  ipcMain.handle('archive:downloadFolderAsFolder', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = archiveService.getItemForUser(currentUser.id, itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.lock_status === 1) return { success: false, error: 'Item is locked. Unlock it first.' };
      const win = getMainWindow();
      const dialogRes = await dialog.showOpenDialog(win, {
        title: 'Choose destination folder',
        properties: ['openDirectory']
      });
      if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
        return { success: false, error: 'Cancelled' };
      }
      return folderService.downloadFolderAsFolder(currentUser.id, itemId, dialogRes.filePaths[0]);
    } catch (err) {
      console.error('[archive:downloadFolderAsFolder]', err);
      return { success: false, error: 'Folder download failed: ' + err.message };
    }
  });

  ipcMain.handle('archive:downloadFolderAsZip', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = archiveService.getItemForUser(currentUser.id, itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.lock_status === 1) return { success: false, error: 'Item is locked. Unlock it first.' };
      const downloadsDir = app.getPath('downloads');
      const safeName = (item.name || 'Folder').replace(/[<>:"/\\|?*]/g, '_');
      const defaultPath = path.join(downloadsDir, safeName + '.zip');
      const win = getMainWindow();
      const saveRes = await dialog.showSaveDialog(win, {
        title: 'Save folder as ZIP',
        defaultPath,
        filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
      });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return folderService.downloadFolderAsZip(currentUser.id, itemId, saveRes.filePath);
    } catch (err) {
      console.error('[archive:downloadFolderAsZip]', err);
      return { success: false, error: 'ZIP download failed: ' + err.message };
    }
  });

  /* APPS & GAMES */
  ipcMain.handle('apps:pickAndUpload', async (event, payload) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const category = payload && payload.category === 'Games' ? 'Games' : 'Apps';
      const appType = (payload && payload.appType) || 'Portable';
      const metadata = {
        category,
        appType,
        name: payload && payload.name,
        version: payload && payload.version,
        developer: payload && payload.developer,
        description: payload && payload.description,
        supportedOs: payload && payload.supportedOs
      };
      const win = getMainWindow();

      if (appType === 'Folder-based') {
        const dialogRes = await dialog.showOpenDialog(win, {
          title: 'Choose folder-based app or game',
          properties: ['openDirectory']
        });
        if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
          return { success: false, error: 'Cancelled' };
        }
        const item = appService.uploadFolder(currentUser.id, { ...metadata, folderPath: dialogRes.filePaths[0] });
        return { success: true, items: [item], errors: [] };
      }

      const dialogRes = await dialog.showOpenDialog(win, {
        title: 'Choose app/game package(s)',
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'App or Game Packages', extensions: ['exe','msi','zip','rar','7z'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });
      if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
        return { success: false, error: 'Cancelled' };
      }
      const { created, errors } = appService.uploadFiles(currentUser.id, { ...metadata, filePaths: dialogRes.filePaths });
      return { success: true, items: created, errors };
    } catch (err) {
      console.error('[apps:pickAndUpload]', err);
      return { success: false, error: 'Upload failed: ' + err.message };
    }
  });

  ipcMain.handle('apps:getDetails', async (event, itemId) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return appService.getAppDetails(currentUser.id, itemId);
    } catch (err) {
      console.error('[apps:getDetails]', err);
      return { success: false, error: 'Failed to load details.' };
    }
  });

  ipcMain.handle('apps:updateMetadata', async (event, itemId, metadata) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      return appService.updateAppMetadata(currentUser.id, itemId, metadata);
    } catch (err) {
      console.error('[apps:updateMetadata]', err);
      return { success: false, error: 'Failed to update details.' };
    }
  });

  ipcMain.handle('apps:download', async (event, itemId, mode) => {
    if (!currentUser) return { success: false, error: 'Not logged in.' };
    try {
      const item = fileService.getItemById(itemId);
      if (!item) return { success: false, error: 'Item not found.' };
      if (item.archive_status === 1) return { success: false, error: 'Item is archived.' };
      if (item.visibility !== 'public') return { success: false, error: 'Item is private.' };
      if (item.lock_status === 1) return { success: false, error: 'Item is locked.' };
      if (Number(item.is_premium) === 1 && item.user_id !== currentUser.id && !subscriptionService.isPremium(currentUser.id)) {
        return { success: false, error: 'Premium subscription required.' };
      }

      const win = getMainWindow();

      if (item.app_type === 'Folder-based') {
        const rootFolder = folderService.getRootFolderByStorage(item.user_id, item.storage_path);
        if (!rootFolder) return { success: false, error: 'App folder not found.' };

        if (mode === 'folder') {
          const dialogRes = await dialog.showOpenDialog(win, {
            title: 'Choose destination folder',
            properties: ['openDirectory']
          });
          if (dialogRes.canceled || !dialogRes.filePaths || dialogRes.filePaths.length === 0) {
            return { success: false, error: 'Cancelled' };
          }
          return folderService.downloadFolderByIdAsFolder(currentUser.id, rootFolder.id, dialogRes.filePaths[0], item.category);
        }

        const downloadsDir = app.getPath('downloads');
        const safeName = (item.name || 'App').replace(/[<>:"/\\|?*]/g, '_');
        const defaultPath = path.join(downloadsDir, safeName + '.zip');
        const saveRes = await dialog.showSaveDialog(win, {
          title: 'Save app as ZIP',
          defaultPath,
          filters: [{ name: 'ZIP Archives', extensions: ['zip'] }]
        });
        if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
        return folderService.downloadFolderByIdAsZip(currentUser.id, rootFolder.id, saveRes.filePath, item.category);
      }

      const downloadsDir = app.getPath('downloads');
      const defaultPath = path.join(downloadsDir, item.name);
      const saveRes = await dialog.showSaveDialog(win, {
        title: 'Save app/game file as',
        defaultPath
      });
      if (saveRes.canceled || !saveRes.filePath) return { success: false, error: 'Cancelled' };
      return fileService.downloadItem(currentUser.id, itemId, saveRes.filePath);
    } catch (err) {
      console.error('[apps:download]', err);
      return { success: false, error: 'Download failed: ' + err.message };
    }
  });

  /* SHELL */
  ipcMain.handle('shell:showItemInFolder', async (event, fullPath) => {
    try {
      shell.showItemInFolder(fullPath);
      return { success: true };
    } catch (err) {
      console.error('[shell:showItemInFolder]', err);
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('shell:openPath', async (event, fullPath) => {
    try {
      const errMsg = await shell.openPath(fullPath);
      return { success: !errMsg, error: errMsg || '' };
    } catch (err) {
      console.error('[shell:openPath]', err);
      return { success: false, error: err.message };
    }
  });
}

module.exports = { registerIpcHandlers };

