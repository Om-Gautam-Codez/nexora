const fs = require('fs');
const crypto = require('crypto');

const EXTENSION_CATEGORY_MAP = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'bmp', 'tiff', 'psd', 'ai'],
  audio: ['mp3', 'wav'],
  video: ['mp4', 'mkv', 'avi', 'mov'],
  app: ['exe', 'msi']
};

function detectCategory(extension) {
  const ext = (extension || '').toLowerCase().replace(/^\./, '');
  if (EXTENSION_CATEGORY_MAP.image.includes(ext)) return { itemType: 'image', category: 'Images' };
  if (EXTENSION_CATEGORY_MAP.audio.includes(ext)) return { itemType: 'audio', category: 'Audio' };
  if (EXTENSION_CATEGORY_MAP.video.includes(ext)) return { itemType: 'video', category: 'Videos' };
  if (EXTENSION_CATEGORY_MAP.app.includes(ext)) return { itemType: 'app', category: 'Apps' };
  return { itemType: 'file', category: 'Files' };
}

function sanitizeFilename(name) {
  const cleaned = String(name || 'unnamed')
    .replace(/[\\/]/g, '_')
    .replace(/[<>:"|?*\x00-\x1F]/g, '_')
    .replace(/\.\.+/g, '.')
    .trim();
  return cleaned || 'unnamed';
}

function computeHash(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function formatDateTimeParts(date) {
  const d = date instanceof Date ? date : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return {
    dateStr: y + '-' + m + '-' + day,
    timeStr: hh + ':' + mm + ':' + ss,
    iso: d.toISOString()
  };
}

module.exports = {
  detectCategory,
  sanitizeFilename,
  computeHash,
  formatDateTimeParts
};
