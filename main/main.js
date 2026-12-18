const { app, BrowserWindow } = require('electron');
const path = require('path');
const { initDatabase } = require('../database/db');
const { registerIpcHandlers } = require('./ipcHandlers');

let mainWindow;

process.on('uncaughtException', (err) => {
  console.error('[NEXORA main uncaughtException]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[NEXORA main unhandledRejection]', reason);
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 480,
    minHeight: 600,
    title: 'NEXORA',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(async () => {
  try {
    await initDatabase();
    registerIpcHandlers();
  } catch (err) {
    console.error('Startup initialization failed:', err);
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
