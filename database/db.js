const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const { getStoragePaths } = require('../config/config');

let db = null;
let dbFilePath = null;

async function initDatabase() {
  if (db) return db;

  const SQL = await initSqlJs({
    locateFile: (file) => path.join(path.dirname(require.resolve('sql.js')), file)
  });

  const paths = getStoragePaths();
  dbFilePath = paths.dbFile;

  if (fs.existsSync(dbFilePath)) {
    try {
      const fileBuffer = fs.readFileSync(dbFilePath);
      db = new SQL.Database(new Uint8Array(fileBuffer));
    } catch (err) {
      console.error('Database appears corrupted. Backing up and starting fresh:', err.message);
      try {
        const backupPath = dbFilePath + '.corrupt-' + Date.now();
        fs.copyFileSync(dbFilePath, backupPath);
        console.warn('Corrupted DB backed up to:', backupPath);
      } catch (backupErr) {
        console.warn('Could not back up corrupted DB:', backupErr.message);
      }
      db = new SQL.Database();
    }
  } else {
    db = new SQL.Database();
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8').replace(/^\uFEFF/, '');
  try {
    db.exec(schemaSql);
  } catch (err) {
    console.error('Schema initialization error:', err.message);
    throw err;
  }

  try {
    const res = db.exec('PRAGMA table_info(items)');
    const cols = res && res[0] ? res[0].values.map((v) => v[1]) : [];
    if (!cols.includes('folder_id')) db.run('ALTER TABLE items ADD COLUMN folder_id INTEGER');
    if (!cols.includes('supported_os')) db.run('ALTER TABLE items ADD COLUMN supported_os TEXT');
    if (!cols.includes('app_type')) db.run('ALTER TABLE items ADD COLUMN app_type TEXT');
  } catch (err) {
    console.warn('Migration check failed:', err.message);
  }

  saveDatabase();
  return db;
}

function saveDatabase() {
  if (!db || !dbFilePath) return;
  try {
    const data = db.export();
    fs.writeFileSync(dbFilePath, Buffer.from(data));
  } catch (err) {
    console.error('Failed to save database:', err.message);
  }
}

function run(sql, params = []) {
  if (!db) throw new Error('Database not initialized');
  db.run(sql, params);
  saveDatabase();
  const res = db.exec('SELECT last_insert_rowid() AS id, changes() AS changes');
  const id = res[0]?.values?.[0]?.[0] ?? null;
  const changes = res[0]?.values?.[0]?.[1] ?? 0;
  return { lastInsertRowid: id, changes };
}

function get(sql, params = []) {
  if (!db) throw new Error('Database not initialized');
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    if (stmt.step()) return stmt.getAsObject();
    return null;
  } finally {
    stmt.free();
  }
}

function all(sql, params = []) {
  if (!db) throw new Error('Database not initialized');
  const stmt = db.prepare(sql);
  const rows = [];
  try {
    stmt.bind(params);
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

module.exports = { initDatabase, saveDatabase, run, get, all };
