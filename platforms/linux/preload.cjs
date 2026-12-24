const os = require('os');
const { contextBridge, ipcRenderer } = require('electron');

function detectDeviceLabel() {
  const host = (os.hostname() || '').replace(/\.local$/i, '').slice(0, 28);
  let base = 'Linux · Desktop';
  if (process.platform === 'win32') {
    const exe = (process.execPath || '').toLowerCase();
    base = exe.includes('\\programs\\hz life os') ? 'Windows · Installer' : 'Windows · Portable';
  } else if (process.platform === 'darwin') {
    base = 'macOS · Desktop';
  } else if (process.env.FLATPAK_ID) {
    base = 'Linux · Flatpak';
  } else if (process.env.APPIMAGE) {
    base = 'Linux · AppImage';
  } else if ((process.execPath || '').startsWith('/opt/hz-life-os')) {
    base = 'Linux · Arch / AUR';
  }
  return host ? `${base} (${host})` : base;
}

contextBridge.exposeInMainWorld('hzNative', {
  platform: process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux',
  deviceLabel: detectDeviceLabel(),
  request: (operation, payload) => ipcRenderer.invoke('hz.native', operation, payload),
});
ipcRenderer.on('hz.open-item', (_event, app, item) => {
  window.dispatchEvent(new CustomEvent('hz-open-item', { detail: { app, item } }));
});
