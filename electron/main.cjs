// Electron shell: wraps the exact same index.html the web build uses.
// `npm run desktop` to run, `npm run build:win` -> dist/AetherisChronoDrift.exe
const { app, BrowserWindow } = require('electron');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540,
    backgroundColor: '#05080b', autoHideMenuBar: true, title: 'AETHERIS: The Chrono-Drift',
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, '..', 'index.html'));
  // In a browser the page asks before it is left during play. Electron shows no such question, it just refuses to close.
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
}
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
