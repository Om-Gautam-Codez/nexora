const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const APP_NAME = 'NEXORA';

function getAppDataDir() {
  return app.getPath('userData');
}

function getStoragePaths() {
  const base = getAppDataDir();
  const paths = {
    base,
    uploads: path.join(base, 'storage', 'uploads'),
    downloads: path.join(base, 'storage', 'downloads'),
    temp: path.join(base, 'storage', 'temp'),
    archive: path.join(base, 'storage', 'archive'),
    logs: path.join(base, 'storage', 'logs'),
    database: path.join(base, 'database'),
    dbFile: path.join(base, 'database', 'nexora.sqlite')
  };

  [paths.uploads, paths.downloads, paths.temp, paths.archive, paths.logs, paths.database]
    .forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

  return paths;
}

module.exports = { APP_NAME, getAppDataDir, getStoragePaths };
