const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../database/db');
const { getStoragePaths } = require('../config/config');
const { sanitizeFilename, computeHash, formatDateTimeParts } = require('../utils/fileUtils');
const zipService = require('./zipService');
const subscriptionService = require('./subscriptionService');

function userUploadsRoot(userId) {
  return path.join(getStoragePaths().uploads, String(userId));
}

function resolveStoragePath(userId, relPosix) {
  const root = userUploadsRoot(userId);
  const parts = String(relPosix || '').split('/').filter(Boolean);
  return path.join(root, ...parts);
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const e of entries) {
    if (e.isSymbolicLink()) continue;
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDirRecursive(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

function getUniquePath(basePath) {
  if (!fs.existsSync(basePath)) return basePath;
  let i = 1;
  while (true) {
    const candidate = basePath + ' (' + i + ')';
    if (!fs.existsSync(candidate)) return candidate;
    i++;
  }
}

function insertFolder(userId, name, parentId, rootId, relativePath, storagePath, dateStr, timeStr, iso) {
  const res = db.run(
    'INSERT INTO folders (user_id, name, parent_folder_id, root_folder_id, relative_path, storage_path, upload_date, upload_time, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, name, parentId, rootId, relativePath, storagePath, dateStr, timeStr, iso]
  );
  const id = res.lastInsertRowid;
  if (rootId === null || rootId === undefined) {
    db.run('UPDATE folders SET root_folder_id = ? WHERE id = ?', [id, id]);
  }
  return id;
}

function registerFolderTree(userId, rootName, rootStorageRel, destRoot, category) {
  const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());
  const rootId = insertFolder(userId, rootName, null, null, '', rootStorageRel, dateStr, timeStr, iso);

  function walk(dirPath, folderId, relativePath) {
    let totalSize = 0;
    let fileCount = 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        const childRel = relativePath ? relativePath + '/' + entry.name : entry.name;
        const childStorageRel = rootStorageRel + '/' + childRel;
        const childFolderId = insertFolder(
          userId, entry.name, folderId, rootId, childRel, childStorageRel, dateStr, timeStr, iso
        );
        const sub = walk(full, childFolderId, childRel);
        totalSize += sub.totalSize;
        fileCount += sub.fileCount;
      } else if (entry.isFile()) {
        const originalName = entry.name;
        const ext = path.extname(originalName).replace(/^\./, '').toLowerCase();
        const { itemType, category: cat } = require('../utils/fileUtils').detectCategory(ext);
        const stat = fs.statSync(full);
        const hash = computeHash(full);
        const relForFile = relativePath ? relativePath + '/' + originalName : originalName;
        const fileStorageRel = rootStorageRel + '/' + relForFile;

        db.run(
          'INSERT INTO items (user_id, item_type, name, original_extension, category, size_bytes, storage_path, upload_date, upload_time, uploaded_at, folder_id, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [userId, itemType, originalName, ext, cat, stat.size, fileStorageRel, dateStr, timeStr, iso, folderId, hash]
        );

        totalSize += stat.size;
        fileCount += 1;
      }
    }

    db.run('UPDATE folders SET total_size_bytes = ?, item_count = ? WHERE id = ?', [totalSize, fileCount, folderId]);
    return { totalSize, fileCount };
  }

  const rootStats = walk(destRoot, rootId, '');

  const itemType = category === 'ZIP Folders' ? 'zipfolder' : 'folder';
  const itemRes = db.run(
    'INSERT INTO items (user_id, item_type, name, original_extension, category, size_bytes, storage_path, upload_date, upload_time, uploaded_at, folder_id, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, itemType, rootName, '', category, rootStats.totalSize, rootStorageRel, dateStr, timeStr, iso, null, null]
  );

  const item = db.get('SELECT * FROM items WHERE id = ?', [itemRes.lastInsertRowid]);
  return { item, rootFolderId: rootId };
}

function importFolder(userId, sourceFolderPath) {
  const resolved = path.resolve(sourceFolderPath);
  const rootName = path.basename(resolved) || 'Folder';
  const rootUuid = crypto.randomUUID();
  const destRoot = path.join(userUploadsRoot(userId), 'folders', rootUuid);
  fs.mkdirSync(destRoot, { recursive: true });
  copyDirRecursive(resolved, destRoot);
  const rootStorageRel = 'folders/' + rootUuid;
  return registerFolderTree(userId, rootName, rootStorageRel, destRoot, 'Folders');
}

function importZipAsFolder(userId, zipPath) {
  const base = path.basename(zipPath, path.extname(zipPath)) || 'ZipFolder';
  const rootName = sanitizeFilename(base);
  const rootUuid = crypto.randomUUID();
  const destRoot = path.join(userUploadsRoot(userId), 'folders', rootUuid);
  fs.mkdirSync(destRoot, { recursive: true });
  zipService.extractZipSafely(zipPath, destRoot);
  const rootStorageRel = 'folders/' + rootUuid;
  return registerFolderTree(userId, rootName, rootStorageRel, destRoot, 'ZIP Folders');
}

function recordDownload(userId, item) {
  const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());
  db.run(
    'INSERT INTO downloads (user_id, item_id, item_type, item_name, category, size_bytes, download_date, download_time, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, item.id, item.item_type, item.name, item.category, item.size_bytes, dateStr, timeStr, iso]
  );
}

function recordFolderDownload(userId, folder, category) {
  const { dateStr, timeStr, iso } = formatDateTimeParts(new Date());
  db.run(
    'INSERT INTO downloads (user_id, item_id, item_type, item_name, category, size_bytes, download_date, download_time, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, null, 'folder', folder.name, category || 'Folders', folder.total_size_bytes || 0, dateStr, timeStr, iso]
  );
}

function getRootFolderByStorage(userId, storageRelPath) {
  return db.get(
    'SELECT * FROM folders WHERE user_id = ? AND storage_path = ? AND parent_folder_id IS NULL',
    [userId, storageRelPath]
  );
}

function getFolderByIdRaw(folderId) {
  return db.get('SELECT * FROM folders WHERE id = ?', [folderId]);
}

function downloadFolderAsFolder(userId, itemId, destinationParentDir) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (!(item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based')) {
    return { success: false, error: 'This item is not a folder.' };
  }

  const sourcePath = resolveStoragePath(item.user_id, item.storage_path);
  if (!fs.existsSync(sourcePath)) return { success: false, error: 'Stored folder is missing on disk.' };

  const targetName = sanitizeFilename(item.name) || 'Folder';
  const targetPath = getUniquePath(path.join(destinationParentDir, targetName));
  fs.mkdirSync(targetPath, { recursive: true });
  copyDirRecursive(sourcePath, targetPath);
  recordDownload(userId, item);
  return { success: true, destination: targetPath };
}

function downloadFolderAsZip(userId, itemId, destZipPath) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  if (!(item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based')) {
    return { success: false, error: 'This item is not a folder.' };
  }

  const sourcePath = resolveStoragePath(item.user_id, item.storage_path);
  if (!fs.existsSync(sourcePath)) return { success: false, error: 'Stored folder is missing on disk.' };

  const targetName = sanitizeFilename(item.name) || 'Folder';
  fs.mkdirSync(path.dirname(destZipPath), { recursive: true });
  zipService.createZipFromFolder(sourcePath, destZipPath, targetName);
  recordDownload(userId, item);
  return { success: true, destination: destZipPath };
}

function deleteFolderItem(userId, itemId) {
  const item = db.get('SELECT * FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  if (!item) return { success: false, error: 'Item not found.' };
  const allowed = item.item_type === 'folder' || item.item_type === 'zipfolder' || item.app_type === 'Folder-based';
  if (!allowed) {
    return { success: false, error: 'This item is not a folder.' };
  }

  const rootFolder = getRootFolderByStorage(userId, item.storage_path);

  if (rootFolder) {
    const allFolders = db.all(
      'SELECT id FROM folders WHERE user_id = ? AND root_folder_id = ?',
      [userId, rootFolder.id]
    );
    const ids = allFolders.map((f) => f.id);
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      db.run('DELETE FROM items WHERE user_id = ? AND folder_id IN (' + placeholders + ')', [userId, ...ids]);
      db.run('DELETE FROM folders WHERE user_id = ? AND root_folder_id = ?', [userId, rootFolder.id]);
    }
  }

  const sourcePath = resolveStoragePath(userId, item.storage_path);
  try {
    fs.rmSync(sourcePath, { recursive: true, force: true });
  } catch (err) {
    console.warn('[deleteFolderItem] rmSync failed:', err.message);
  }

  db.run('DELETE FROM items WHERE id = ? AND user_id = ?', [itemId, userId]);
  return { success: true };
}

function canAccessFolderForUser(currentUserId, folder) {
  if (!folder) return { allowed: false, error: 'Folder not found.' };
  if (folder.archive_status === 1) return { allowed: false, error: 'Folder is archived.' };
  if (folder.visibility !== 'public') return { allowed: false, error: 'Folder is private.' };
  if (Number(folder.is_premium) === 1 && folder.user_id !== currentUserId && !subscriptionService.isPremium(currentUserId)) {
    return { allowed: false, error: 'Premium subscription required.' };
  }
  return { allowed: true };
}

function downloadFolderByIdAsFolder(currentUserId, folderId, destinationParentDir, category) {
  const folder = getFolderByIdRaw(folderId);
  const access = canAccessFolderForUser(currentUserId, folder);
  if (!access.allowed) return { success: false, error: access.error };

  const sourcePath = resolveStoragePath(folder.user_id, folder.storage_path);
  if (!fs.existsSync(sourcePath)) return { success: false, error: 'Stored folder is missing on disk.' };

  const targetName = sanitizeFilename(folder.name) || 'Folder';
  const targetPath = getUniquePath(path.join(destinationParentDir, targetName));
  fs.mkdirSync(targetPath, { recursive: true });
  copyDirRecursive(sourcePath, targetPath);
  recordFolderDownload(currentUserId, folder, category || 'Folders');
  return { success: true, destination: targetPath };
}

function downloadFolderByIdAsZip(currentUserId, folderId, destZipPath, category) {
  const folder = getFolderByIdRaw(folderId);
  const access = canAccessFolderForUser(currentUserId, folder);
  if (!access.allowed) return { success: false, error: access.error };

  const sourcePath = resolveStoragePath(folder.user_id, folder.storage_path);
  if (!fs.existsSync(sourcePath)) return { success: false, error: 'Stored folder is missing on disk.' };

  const targetName = sanitizeFilename(folder.name) || 'Folder';
  fs.mkdirSync(path.dirname(destZipPath), { recursive: true });
  zipService.createZipFromFolder(sourcePath, destZipPath, targetName);
  recordFolderDownload(currentUserId, folder, category || 'Folders');
  return { success: true, destination: destZipPath };
}

module.exports = {
  importFolder,
  importZipAsFolder,
  downloadFolderAsFolder,
  downloadFolderAsZip,
  deleteFolderItem,
  resolveStoragePath,
  getFolderByIdRaw,
  getRootFolderByStorage,
  downloadFolderByIdAsFolder,
  downloadFolderByIdAsZip
};
