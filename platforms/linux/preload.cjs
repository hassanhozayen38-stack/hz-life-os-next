const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hzNative', {
  platform: 'Linux',
  request: (operation, payload) => ipcRenderer.invoke('hz.native', operation, payload),
});
ipcRenderer.on('hz.open-item', (_event, app, item) => {
  window.dispatchEvent(new CustomEvent('hz-open-item', { detail: { app, item } }));
});
