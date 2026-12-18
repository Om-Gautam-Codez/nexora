const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

function getFilePath() {
  const dir = path.join(app.getPath('userData'), 'settings');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'saved-credentials.json');
}

function readAll() {
  try {
    const p = getFilePath();
    if (!fs.existsSync(p)) return [];
    const raw = fs.readFileSync(p, 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    return [];
  }
}

function writeAll(arr) {
  fs.writeFileSync(getFilePath(), JSON.stringify(arr, null, 2), 'utf8');
}

function encryptPassword(password) {
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable()) {
      return { enc: 'safe', value: safeStorage.encryptString(password).toString('base64') };
    }
  } catch (err) {
    // fall through
  }
  return { enc: 'b64', value: Buffer.from(String(password), 'utf8').toString('base64') };
}

function decryptPassword(entry) {
  try {
    if (entry.enc === 'safe' && safeStorage && safeStorage.isEncryptionAvailable && safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(Buffer.from(entry.value, 'base64'));
    }
    return Buffer.from(entry.value || '', 'base64').toString('utf8');
  } catch (err) {
    return '';
  }
}

function listSaved() {
  return readAll()
    .map((e) => ({
      name: e.name,
      password: decryptPassword(e),
      savedAt: e.savedAt || ''
    }))
    .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}

function saveCredential(name, password) {
  const trimmed = String(name || '').trim();
  if (!trimmed || !password) return { success: false, error: 'Name and password are required.' };

  const arr = readAll();
  const idx = arr.findIndex((e) => String(e.name).toLowerCase() === trimmed.toLowerCase());
  const record = {
    name: trimmed,
    savedAt: new Date().toISOString(),
    ...encryptPassword(password)
  };

  if (idx >= 0) arr[idx] = record;
  else arr.push(record);

  writeAll(arr);
  return { success: true };
}

function deleteCredential(name) {
  const trimmed = String(name || '').trim();
  const arr = readAll();
  const filtered = arr.filter((e) => String(e.name).toLowerCase() !== trimmed.toLowerCase());
  writeAll(filtered);
  return { success: true };
}

module.exports = { listSaved, saveCredential, deleteCredential };
