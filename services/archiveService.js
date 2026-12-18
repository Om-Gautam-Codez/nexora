const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../database/db');
const { getStoragePaths } = require('../config/config');
const folderService = require('./folderService');
const { validatePassword, validateRecoveryPhrase } = require('../utils/validation');
const { sanitizeFilename, computeHash, formatDateTimeParts } = require('../utils/fileUtils');

const ARCHIVE_CATEGORIES = ['Files', 'Folders', 'ZIP Folders', 'Images', 'Apps', 'Audio', 'Videos', 'Games'];

const IMAGE_EXTS = ['jpg','jpeg','png','gif','svg','webp','bmp','tiff','psd','ai'];
const AUDIO_EXTS = ['mp3','wav'];
const VIDEO_EXTS = ['mp4','mkv','avi','mov'];
const APP_EXTS = ['exe','msi'];
const GAME_EXTS = ['exe','msi','zip','rar','7z'];

function generateSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashSecret(secret, salt) {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function compareSecret(candidate, storedHash, salt) {
  const candidateHash = hashSecret(candidate, salt);
  const storedBuf = Buffer.from(storedHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');
  return storedBuf.length === candidateBuf.length && crypto.timingSafeEqual(storedBuf, candidateBuf);
}

function getArchiveSettings(userId) {
  return db.get('SELECT * FROM archive_settings WHERE user_id = ?', [userId]);
}

function getArchiveStatus(userId) {
  const row = getArchiveSettings(userId);
  return { isSet: !!row };
}

function setArchivePassword(userId, payload) {
  const data = payload || {};
  const password = data.password;
  const confirmPassword = data.confirmPassword;
  const recoveryPhrase = data.recoveryPhrase;

  if (getArchiveSettings(userId)) {
    return { success: false, error: 'Archive password is already set. Use Change Archive Password.' };
  }
  if (!password) return { success: false, error: 'Password is required.' };
  if (password !== confirmPassword) return { success: false, error: 'Passwords do not match.' };

  const passResult = validatePassword(password);
  if (!passResult.valid) return { success: false, error: passResult.errors.join(' ') };

  const recErr = validateRecoveryPhrase(recoveryPhrase);
  if (recErr) return { success: false, error: recErr };

  const passwordSalt = generateSalt();
  const passwordHash = hashSecret(password, passwordSalt);
  const recoverySalt = generateSalt();
  const recoveryHash = hashSecret(String(recoveryPhrase).trim(), recoverySalt);

  db.run(
    'INSERT INTO archive_settings (user_id, password_hash, password_salt, recovery_hash, recovery_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, passwordHash, passwordSalt, recoveryHash, recoverySalt, new Date().toISOString()]
  );

  return { success: true };
}

function changeArchivePassword(userId, payload) {
  const data = payload || {};
  const row = getArchiveSettings(userId);
  if (!row) return { success: false, error: 'Archive password is not set yet.' };

  const mode = data.mode;
  const newPassword = data.newPassword;
  const newPasswordConfirm = data.newPasswordConfirm;

  if (!newPassword) return { success: false, error: 'New password is required.' };
  if (newPassword !== newPasswordConfirm) return { success: false, error: 'New passwords do not match.' };

  const passResult = validatePassword(newPassword);
  if (!passResult.valid) return { success: false, error: passResult.errors.join(' ') };

  if (mode === 'old') {
    const oldPassword = data.oldPassword;
    const oldPasswordConfirm = data.oldPasswordConfirm;
    if (!oldPassword || !oldPasswordConfirm) {
      return { success: false, error: 'Please enter your current archive password twice.' };
    }
    if (oldPassword !== oldPasswordConfirm) {
      return { success: false, error: 'Current archive passwords do not match.' };
    }
    if (!compareSecret(oldPassword, row.password_hash, row.password_salt)) {
      return { success: false, error: 'Current archive password is incorrect.' };
    }
  } else if (mode === 'phrase') {
    const recoveryPhrase = data.recoveryPhrase;
    if (!recoveryPhrase) return { success: false, error: 'Archive recovery phrase is required.' };
    if (!compareSecret(String(recoveryPhrase).trim(), row.recovery_hash, row.recovery_salt)) {
      return { success: false, error: 'Archive recovery phrase is incorrect.' };
    }
  } else {
    return { success: false, error: 'Unknown verification mode.' };
  }

  const newSalt = generateSalt();
  const newHash = hashSecret(newPassword, newSalt);
  db.run('UPDATE archive_settings SET password_hash = ?, password_salt = ? WHERE user_id = ?', [newHash, newSalt, userId]);
  return { success: true };
}

function verifyArchivePassword(userId, password) {
  const row = getArchiveSettings(userId);
  if (!row) return false;
  return compareSecret(String(password || ''), row.password_hash, row.password_salt);
}

function isAllowedExtensionForArchive(category, ext) {
  const e = String(ext || '').toLowerCase().replace(/^\./, '');
  if (category === 'Images') return IMAGE_EXTS.includes(e);
  if (category === 'Audio') return AUDIO_EXTS.includes(e);
  if (category === 'Videos') return VIDEO_EXTS.includes(e);
  if (category === 'Apps') return APP_EXTS.includes(e);
  if (category === 'Games') return GAME_EXTS.includes(e);
  if (category === 'Files') {
    return !(IMAGE_EXTS.concat(AUDIO_EXTS, VIDEO_EXTS, APP_EXTS).includes(e));
  }
  return false;
}

function getAllowedExtensionsForCategory(category) {
  if (category === 'Images') return IMAGE_EXTS.slice();
  if (category === 'Audio') return AUDIO_EXTS.slice();
  if (category === 'Videos') return VIDEO_EXTS.slice();
  if (category === 'Apps') return APP_EXTS.slice();
  if (category === 'Games') return GAME_EXTS.slice();
  if (category === 'ZIP Folders') return ['zip'];
  return null;
}

function itemTypeForCategory(category) {
  if (category === 'Images') return 'image';
  if (category === 'Audio') return 'audio';
  if (category === 'Videos') return 'video';
  if (category === 'Apps') return 'app';
  if (category === 'Games') return 'game';
  if (category === 'Folders') return 'folder';
  if (category === 'ZIP Folders') return 'zipfolder';
  return 'file';
}

function uploadFilesToArchive(userId, category, filePaths) {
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

      if (!isAllowedExtensionForArchive(category, ext)) {
        errors.push({ file: originalName, error: 'This category only accepts ' + category + '.' });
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
      const itemType = itemTypeForCategory(category);

      const result = db.run(
        'INSERT INTO items (user_id, item_type, name, original_extension, category, size_bytes, storage_path, upload_date, upload_time, uploaded_at, archive_status, visibility, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        [userId, itemType, originalName, ext, category, finalStat.size, storedName, dateStr, timeStr, iso, 'private', hash]
      );

      created.push(db.get('SELECT * FROM items WHERE id = ?', [result.lastInsertRowid]));
    } catch (err) {
      console.error('[archiveService.uploadFilesToArchive] failed:', src, err);
      errors.push({ file: src, error: err.message });
    }
  }

  return { created, errors };
}

function setArchiveFlagForItem(userId, item, status) {
  const visibility = status ? 'private' : 'public';
  db.run('UPDATE items SET archive_status = ?, visibility = ? WHERE id = ? AND user_id = ?', [status, visibility, item.id, userId]);

  if (item.item_type === 'folder' || item.item_type === 'zipfolder') {
    const rootFolder = db.get(
      'SELECT * FROM folders WHERE user_id = ? AND storage_path = ? AND parent_folder_id IS NULL',
      [userId, item.storage_path]
    );
    if (rootFolder) {
      const allFolders = db.all('SELECT id FROM folders WHERE user_id = ? AND root_folder_id = ?', [userId, rootFolder.id]);
      const ids = allFolders.map((f) => f.id);
      db.run('UPDATE folders SET archive_status = ?, visibility = ? WHERE user_id = ? AND root_folder_id = ?', [status, visibility, userId, rootFolder.id]);
      if (ids.length > 0) {
        const placeholders = ids.map(() => '?').join(',');
        db.run('UPDATE items SET archive_status = ?, visibility = ? WHERE user_id = ? AND folder_id IN (' + placeholders + ')', [status, visibility, userId, ...ids]);
      }
    }
  }
}

function importFolderToArchive(userId, folderPath) {
  const result = folderService.importFolder(userId, folderPath);
  setArchiveFlagForItem(userId, result.item, 1);
  return result.item;
}

function importZipToArchive(userId, zipPath) {
  const result = folderService.importZipAsFolder(userId, zipPath);
  setArchiveFlagForItem(userId, result.item, 1);
  return result.item;
}

function archiveItem(userId, itemId) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.archive_status === 1) return { success: false, error: 'Item is already archived.' };
  setArchiveFlagForItem(userId, item, 1);
  return { success: true };
}

function unarchiveItem(userId, itemId) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.archive_status !== 1) return { success: false, error: 'Item is not archived.' };
  db.run('UPDATE items SET lock_status = 0 WHERE id = ? AND user_id = ?', [itemId, userId]);
  setArchiveFlagForItem(userId, item, 0);
  return { success: true };
}

function listArchiveCategory(userId, category) {
  return db.all(
    'SELECT * FROM items WHERE user_id = ? AND archive_status = 1 AND category = ? AND folder_id IS NULL ORDER BY uploaded_at DESC',
    [userId, category]
  );
}

function getCategoryCounts(userId) {
  const rows = db.all(
    'SELECT category, COUNT(*) AS c FROM items WHERE user_id = ? AND archive_status = 1 AND folder_id IS NULL GROUP BY category',
    [userId]
  );
  const counts = {};
  for (const cat of ARCHIVE_CATEGORIES) counts[cat] = 0;
  for (const r of rows) counts[r.category] = r.c;
  return counts;
}

function lockItem(userId, itemId) {
  const settings = getArchiveSettings(userId);
  if (!settings) return { success: false, needsSetup: true, error: 'Archive password is not set yet.' };

  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (item.archive_status !== 1) return { success: false, error: 'Only archived items can be locked.' };

  db.run('UPDATE items SET lock_status = 1 WHERE id = ? AND user_id = ?', [itemId, userId]);
  return { success: true };
}

function unlockItem(userId, itemId, password) {
  const settings = getArchiveSettings(userId);
  if (!settings) return { success: false, error: 'Archive password is not set yet.' };

  if (!verifyArchivePassword(userId, password)) {
    return { success: false, error: 'Incorrect archive password.' };
  }

  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };

  db.run('UPDATE items SET lock_status = 0 WHERE id = ? AND user_id = ?', [itemId, userId]);
  return { success: true };
}

function getItemForUser(userId, itemId) {
  return db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
}

module.exports = {
  ARCHIVE_CATEGORIES,
  getArchiveStatus,
  setArchivePassword,
  changeArchivePassword,
  verifyArchivePassword,
  isAllowedExtensionForArchive,
  getAllowedExtensionsForCategory,
  uploadFilesToArchive,
  importFolderToArchive,
  importZipToArchive,
  archiveItem,
  unarchiveItem,
  listArchiveCategory,
  getCategoryCounts,
  lockItem,
  unlockItem,
  getItemForUser
};
