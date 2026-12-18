const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../database/db');
const { getStoragePaths } = require('../config/config');
const { sanitizeFilename, computeHash, formatDateTimeParts } = require('../utils/fileUtils');
const folderService = require('./folderService');
const subscriptionService = require('./subscriptionService');

const EXECUTABLE_EXTS = ['exe','msi','bat','cmd','com','scr','ps1','app','dmg','sh'];
const PACKAGE_EXTS = ['zip','rar','7z'];
const ALLOWED_APP_EXTS = EXECUTABLE_EXTS.concat(PACKAGE_EXTS);

function itemTypeForCategory(category) {
  return category === 'Games' ? 'game' : 'app';
}

function isExecutableExtension(ext) {
  const e = String(ext || '').toLowerCase().replace(/^\./, '');
  return EXECUTABLE_EXTS.includes(e);
}

function uploadFiles(userId, payload) {
  const { category, appType, name, version, developer, description, supportedOs, filePaths } = payload || {};
  const cat = category === 'Games' ? 'Games' : 'Apps';
  const itemType = itemTypeForCategory(cat);
  const paths = getStoragePaths();
  const userDir = path.join(paths.uploads, String(userId));
  fs.mkdirSync(userDir, { recursive: true });
  const created = [];
  const errors = [];

  for (const src of (filePaths || [])) {
    try {
      const stat = fs.statSync(src);
      if (!stat.isFile()) { errors.push({ file: src, error: 'Not a regular file' }); continue; }
      const originalName = path.basename(src);
      const ext = path.extname(originalName).replace(/^\./, '').toLowerCase();
      if (!ALLOWED_APP_EXTS.includes(ext)) {
        errors.push({ file: originalName, error: 'Unsupported app/game package type: .' + ext });
        continue;
      }
      const safeName = sanitizeFilename(originalName);
      const uniqueId = crypto.randomUUID();
      const storedName = uniqueId + '__' + safeName;
      const destPath = path.join(userDir, storedName);
      fs.copyFileSync(src, destPath);
      const finalStat = fs.statSync(destPath);
      const hash = computeHash(destPath);
      const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());
      const displayName = (name && String(name).trim() && filePaths.length === 1) ? String(name).trim() : originalName;
      const res = db.run(
        'INSERT INTO items (user_id, item_type, name, original_extension, category, size_bytes, storage_path, description, version, developer, upload_date, upload_time, uploaded_at, archive_status, visibility, hash, supported_os, app_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)',
        [userId, itemType, displayName, ext, cat, finalStat.size, storedName, description || '', version || '', developer || '', dateStr, timeStr, iso, 'public', hash, supportedOs || '', appType || 'Portable']
      );
      created.push(db.get('SELECT * FROM items WHERE id = ?', [res.lastInsertRowid]));
    } catch (err) {
      console.error('[appService.uploadFiles] failed:', src, err);
      errors.push({ file: src, error: err.message });
    }
  }
  return { created, errors };
}

function uploadFolder(userId, payload) {
  const { category, name, version, developer, description, supportedOs, folderPath } = payload || {};
  const cat = category === 'Games' ? 'Games' : 'Apps';
  const itemType = itemTypeForCategory(cat);
  const result = folderService.importFolder(userId, folderPath);
  const rootItem = result.item;
  const displayName = (name && String(name).trim()) ? String(name).trim() : rootItem.name;

  db.run(
    'UPDATE items SET item_type = ?, category = ?, name = ?, app_type = ?, description = ?, version = ?, developer = ?, supported_os = ? WHERE id = ? AND user_id = ?',
    [itemType, cat, displayName, 'Folder-based', description || '', version || '', developer || '', supportedOs || '', rootItem.id, userId]
  );

  if (displayName !== rootItem.name) {
    const rootFolder = folderService.getRootFolderByStorage(userId, rootItem.storage_path);
    if (rootFolder) db.run('UPDATE folders SET name = ? WHERE id = ? AND user_id = ?', [displayName, rootFolder.id, userId]);
  }

  return db.get('SELECT * FROM items WHERE id = ?', [rootItem.id]);
}

function getAppDetails(userId, itemId) {
  const item = db.get('SELECT * FROM items WHERE id = ?', [itemId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.archive_status === 1) return { success: false, error: 'Item is archived.' };
  if (item.visibility !== 'public') return { success: false, error: 'Item is private.' };
  if (Number(item.is_premium) === 1 && item.user_id !== userId && !subscriptionService.isPremium(userId)) {
    return { success: false, error: 'Premium subscription required.' };
  }
  let folderId = null;
  if (item.app_type === 'Folder-based') {
    const root = folderService.getRootFolderByStorage(item.user_id, item.storage_path);
    if (root) folderId = root.id;
  }
  return { success: true, item, folderId };
}

function updateAppMetadata(userId, itemId, metadata) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  const data = metadata || {};
  const fields = [];
  const params = [];

  if (data.name !== undefined) {
    const newName = String(data.name).trim();
    if (newName) { fields.push('name = ?'); params.push(newName); }
  }
  if (data.version !== undefined) { fields.push('version = ?'); params.push(String(data.version)); }
  if (data.developer !== undefined) { fields.push('developer = ?'); params.push(String(data.developer)); }
  if (data.description !== undefined) { fields.push('description = ?'); params.push(String(data.description)); }
  if (data.supported_os !== undefined) { fields.push('supported_os = ?'); params.push(String(data.supported_os)); }
  if (data.app_type !== undefined && item.app_type !== 'Folder-based') {
    fields.push('app_type = ?'); params.push(String(data.app_type));
  }

  if (fields.length === 0) return { success: true, item };
  params.push(itemId, userId);
  db.run('UPDATE items SET ' + fields.join(', ') + ' WHERE id = ? AND user_id = ?', params);

  if (data.name !== undefined && item.app_type === 'Folder-based') {
    const newName = String(data.name).trim();
    if (newName) {
      const rootFolder = folderService.getRootFolderByStorage(userId, item.storage_path);
      if (rootFolder) db.run('UPDATE folders SET name = ? WHERE id = ? AND user_id = ?', [newName, rootFolder.id, userId]);
    }
  }

  const updated = db.get('SELECT * FROM items WHERE id = ?', [itemId]);
  return { success: true, item: updated };
}

module.exports = { uploadFiles, uploadFolder, getAppDetails, updateAppMetadata, isExecutableExtension, EXECUTABLE_EXTS, PACKAGE_EXTS };
