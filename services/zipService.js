const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { sanitizeFilename } = require('../utils/fileUtils');

function sanitizeZipEntry(entryName) {
  let normalized = String(entryName || '').replace(/\\/g, '/');
  if (normalized.startsWith('/')) throw new Error('Unsafe absolute zip entry: ' + entryName);
  normalized = normalized.replace(/^[a-zA-Z]:\//, '');
  const parts = normalized.split('/').filter((p) => p && p !== '.');
  if (parts.some((p) => p === '..')) throw new Error('Unsafe zip entry: ' + entryName);
  return parts.map((p) => sanitizeFilename(p));
}

function extractZipSafely(zipPath, destDir) {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();
  const destRoot = path.resolve(destDir);
  fs.mkdirSync(destRoot, { recursive: true });

  for (const entry of entries) {
    const parts = sanitizeZipEntry(entry.entryName);
    if (parts.length === 0) continue;
    const target = path.resolve(destRoot, ...parts);
    if (target !== destRoot && !target.startsWith(destRoot + path.sep)) {
      throw new Error('Zip entry escapes destination: ' + entry.entryName);
    }
    if (entry.isDirectory) {
      fs.mkdirSync(target, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.getData());
    }
  }
}

function addFolderToZip(zip, dirPath, relPrefix) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const e of entries) {
    if (e.isSymbolicLink()) continue;
    const full = path.join(dirPath, e.name);
    const rel = relPrefix ? relPrefix + '/' + e.name : e.name;
    if (e.isDirectory()) addFolderToZip(zip, full, rel);
    else if (e.isFile()) zip.addFile(rel, fs.readFileSync(full));
  }
}

function createZipFromFolder(sourceDir, destZipPath, rootName) {
  const zip = new AdmZip();
  const safeRoot = sanitizeFilename(rootName || 'Folder');
  addFolderToZip(zip, sourceDir, safeRoot);
  zip.writeZip(destZipPath);
}

module.exports = { extractZipSafely, createZipFromFolder };
