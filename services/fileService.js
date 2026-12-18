const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../database/db');
const { getStoragePaths } = require('../config/config');
const { detectCategory, sanitizeFilename, computeHash, formatDateTimeParts } = require('../utils/fileUtils');

function uploadFiles(userId, filePaths) {
  const paths = getStoragePaths();
  const userDir = path.join(paths.uploads, String(userId));
  fs.mkdirSync(userDir, { recursive: true });

  const created = [];
  const errors = [];

  for (const src of filePaths) {
    try {
      const stat = fs.statSync(src);
      if (!stat.isFile()) {
        errors.push({ file: src, error: 'Not a regular file' });
        continue;
      }

      const originalName = path.basename(src);
      const ext = path.extname(originalName).replace(/^\./, '').toLowerCase();
      const { itemType, category } = detectCategory(ext);

      const safeName = sanitizeFilename(originalName);
      const uniqueId = crypto.randomUUID();
      const storedName = uniqueId + '__' + safeName;
      const destPath = path.join(userDir, storedName);

      fs.copyFileSync(src, destPath);
      const finalStat = fs.statSync(destPath);
      const hash = computeHash(destPath);
      const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());

      const result = db.run(
        'INSERT INTO items (user_id, item_type, name, original_extension, category, size_bytes, storage_path, upload_date, upload_time, uploaded_at, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [userId, itemType, originalName, ext, category, finalStat.size, storedName, dateStr, timeStr, iso, hash]
      );

      created.push(db.get('SELECT * FROM items WHERE id = ?', [result.lastInsertRowid]));
    } catch (err) {
      console.error('[fileService.uploadFiles] failed:', src, err);
      errors.push({ file: src, error: err.message });
    }
  }

  return { created, errors };
}

function listUserUploads(userId) {
  return db.all(
    'SELECT * FROM items WHERE user_id = ? AND folder_id IS NULL AND archive_status = 0 ORDER BY uploaded_at DESC',
    [userId]
  );
}

function getItemById(itemId) {
  return db.get('SELECT * FROM items WHERE id = ?', [itemId]);
}

function downloadItem(userId, itemId, destinationPath) {
  const item = getItemById(itemId);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.item_type === 'folder' || item.item_type === 'zipfolder') {
    return { success: false, error: 'Use folder download option for this item.' };
  }
  if (item.app_type === 'Folder-based') {
    return { success: false, error: 'Use folder or ZIP download for this item.' };
  }

  const paths = getStoragePaths();
  const sourcePath = path.join(paths.uploads, String(item.user_id), item.storage_path);

  if (!fs.existsSync(sourcePath)) {
    return { success: false, error: 'Stored file is missing on disk.' };
  }

  try {
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.copyFileSync(sourcePath, destinationPath);
  } catch (err) {
    return { success: false, error: 'Failed to write destination: ' + err.message };
  }

  const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());
  db.run(
    'INSERT INTO downloads (user_id, item_id, item_type, item_name, category, size_bytes, download_date, download_time, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, itemId, item.item_type, item.name, item.category, item.size_bytes, dateStr, timeStr, iso]
  );

  return { success: true, destination: destinationPath };
}

function deleteItem(userId, itemId) {
  const item = getItemById(itemId);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.user_id !== userId) return { success: false, error: 'You can only delete your own uploads.' };

  const paths = getStoragePaths();
  const filePath = path.join(paths.uploads, String(item.user_id), item.storage_path);

  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (err) {
    console.warn('[deleteItem] could not delete file:', err.message);
  }

  db.run('DELETE FROM items WHERE id = ?', [itemId]);
  return { success: true };
}

function listUserDownloads(userId) {
  return db.all(
    'SELECT * FROM downloads WHERE user_id = ? ORDER BY downloaded_at DESC',
    [userId]
  );
}

function setPremium(userId, itemId, isPremiumFlag) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };

  const flag = isPremiumFlag ? 1 : 0;
  db.run('UPDATE items SET is_premium = ? WHERE id = ? AND user_id = ?', [flag, itemId, userId]);

  if (item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based') {
    const rootFolder = db.get(
      'SELECT * FROM folders WHERE user_id = ? AND storage_path = ? AND parent_folder_id IS NULL',
      [userId, item.storage_path]
    );
    if (rootFolder) {
      const allFolders = db.all(
        'SELECT id FROM folders WHERE user_id = ? AND root_folder_id = ?',
        [userId, rootFolder.id]
      );
      const ids = allFolders.map((f) => f.id);
      db.run('UPDATE folders SET is_premium = ? WHERE user_id = ? AND root_folder_id = ?', [flag, userId, rootFolder.id]);
      if (ids.length > 0) {
        const placeholders = ids.map(() => '?').join(',');
        db.run('UPDATE items SET is_premium = ? WHERE user_id = ? AND folder_id IN (' + placeholders + ')', [flag, userId, ...ids]);
      }
    }
  }

  const updated = db.get('SELECT * FROM items WHERE id = ?', [itemId]);
  return { success: true, item: updated };
}

module.exports = {
  uploadFiles,
  listUserUploads,
  getItemById,
  downloadItem,
  deleteItem,
  listUserDownloads,
  setPremium
};
