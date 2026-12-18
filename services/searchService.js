const db = require('../database/db');
const subscriptionService = require('./subscriptionService');

function attachFolderId(item) {
  if (item.item_type === 'folder' || item.item_type === 'zipfolder') {
    const folder = db.get(
      'SELECT id FROM folders WHERE user_id = ? AND storage_path = ? AND parent_folder_id IS NULL',
      [item.user_id, item.storage_path]
    );
    return { ...item, folderId: folder ? folder.id : null };
  }
  return item;
}

function listRootFiles() {
  return db.all(
    `SELECT * FROM items
     WHERE folder_id IS NULL AND archive_status = 0 AND visibility = 'public' AND is_premium = 0
       AND item_type IN ('file','image','audio','video','app')
     ORDER BY uploaded_at DESC`
  );
}

function listRootFolders(category) {
  const items = db.all(
    `SELECT * FROM items
     WHERE folder_id IS NULL AND archive_status = 0 AND visibility = 'public' AND is_premium = 0
       AND category = ? AND item_type IN ('folder','zipfolder')
     ORDER BY uploaded_at DESC`,
    [category]
  );
  return items.map(attachFolderId);
}

function listCategoryItems(category) {
  return db.all(
    `SELECT * FROM items
     WHERE folder_id IS NULL AND archive_status = 0 AND visibility = 'public' AND is_premium = 0
       AND category = ? AND item_type NOT IN ('folder','zipfolder')
     ORDER BY uploaded_at DESC`,
    [category]
  );
}

function listPremiumItems() {
  const items = db.all(
    `SELECT * FROM items
     WHERE folder_id IS NULL AND archive_status = 0 AND visibility = 'public' AND is_premium = 1
     ORDER BY uploaded_at DESC`
  );
  return items.map(attachFolderId);
}

function getPortalData(userId, portalType) {
  switch (portalType) {
    case 'files':
      return { success: true, locked: false, items: listRootFiles() };
    case 'folders':
      return { success: true, locked: false, items: listRootFolders('Folders') };
    case 'zipfolders':
      return { success: true, locked: false, items: listRootFolders('ZIP Folders') };
    case 'apps':
      return { success: true, locked: false, items: listCategoryItems('Apps') };
    case 'videos':
      return { success: true, locked: false, items: listCategoryItems('Videos') };
    case 'audio':
      return { success: true, locked: false, items: listCategoryItems('Audio') };
    case 'games':
      return { success: true, locked: false, items: listCategoryItems('Games') };
    case 'premium': {
      if (!subscriptionService.isPremium(userId)) {
        return { success: true, locked: true, items: [] };
      }
      return { success: true, locked: false, items: listPremiumItems() };
    }
    default:
      return { success: false, error: 'Unknown portal' };
  }
}

function getFolderByIdRaw(folderId) {
  return db.get('SELECT * FROM folders WHERE id = ?', [folderId]);
}

function getFolderAncestors(folderId) {
  const chain = [];
  let current = db.get('SELECT * FROM folders WHERE id = ?', [folderId]);
  while (current) {
    chain.unshift({ id: current.id, name: current.name });
    if (current.parent_folder_id) {
      current = db.get('SELECT * FROM folders WHERE id = ?', [current.parent_folder_id]);
    } else break;
  }
  return chain;
}

function listFolderChildren(userId, folderId, portalType) {
  const folder = getFolderByIdRaw(folderId);
  if (!folder) return { success: false, error: 'Folder not found.' };
  if (folder.archive_status === 1) return { success: false, error: 'Folder is archived.' };
  if (folder.visibility !== 'public') return { success: false, error: 'Folder is private.' };

  if (Number(folder.is_premium) === 1 && folder.user_id !== userId && !subscriptionService.isPremium(userId)) {
    return { success: false, error: 'Premium subscription required.' };
  }

  const premiumFlag = Number(folder.is_premium) ? 1 : 0;

  const childFolders = db.all(
    'SELECT * FROM folders WHERE parent_folder_id = ? AND archive_status = 0 AND visibility = ? AND is_premium = ? ORDER BY name COLLATE NOCASE',
    [folderId, 'public', premiumFlag]
  );
  const childFiles = db.all(
    'SELECT * FROM items WHERE folder_id = ? AND archive_status = 0 AND visibility = ? AND is_premium = ? ORDER BY name COLLATE NOCASE',
    [folderId, 'public', premiumFlag]
  );
  const ancestors = getFolderAncestors(folderId);
  return { success: true, folder, childFolders, childFiles, ancestors };
}

module.exports = {
  getPortalData,
  listFolderChildren,
  getFolderByIdRaw,
  getFolderAncestors
};
