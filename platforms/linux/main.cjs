const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, protocol, safeStorage, shell, Tray } = require('electron');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const { resolve, join, dirname, basename, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const nativeUpdate = require('./native-update.cjs');
const { createReminderScheduler } = require('./reminders.cjs');

const appId = 'io.github.hassanhozayen38_stack.HZLifeOS';
const origin = 'hzlife://app';
const webRoot = join(__dirname, 'web');
const icon = join(__dirname, 'hz-logo.png');
const liveNotifications = new Set();
let win;
let tray;
let keepInTray = true;
let quitting = false;
let serial = Promise.resolve();
let deepLink;
let watchdog;
const appNames = new Set(['home', 'tasks', 'calendar', 'para', 'habits', 'focus', 'library', 'knowledge', 'finances', 'relationships', 'journal', 'settings']);

protocol.registerSchemesAsPrivileged([{
  scheme: 'hzlife', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
}]);
if (process.platform === 'linux') {
  app.setDesktopName(appId + '.desktop');
  const desktops = (process.env.XDG_CURRENT_DESKTOP ?? '').toLowerCase().split(':');
  // Chromium does not select Secret Service automatically on Hyprland.
  if (desktops.includes('hyprland') && !app.commandLine.hasSwitch('password-store')) {
    app.commandLine.appendSwitch('password-store', 'gnome-libsecret');
  }
}
if (process.platform === 'win32') app.setAppUserModelId(appId);

async function registerWindowsNotifications() {
  const programs = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  await fs.mkdir(programs, { recursive: true });
  const shortcut = join(programs, 'HZ Life OS.lnk');
  let current;
  try { current = shell.readShortcutLink(shortcut); } catch {}
  if (current?.appUserModelId === appId && current.target.toLowerCase() === process.execPath.toLowerCase()) return;
  const path = current && current.appUserModelId !== appId ? join(programs, 'HZ Life OS (Portable).lnk') : shortcut;
  if (!shell.writeShortcutLink(path, {
    target: process.execPath, cwd: dirname(process.execPath), appUserModelId: appId,
  })) throw new Error('Could not register the HZ Life OS notification shortcut');
}

const startHiddenArg = process.argv.includes('--hidden');
const vaultConfigFile = () => join(app.getPath('userData'), 'vault-config.json');
let cachedVaultBase = null;

function defaultVaultBase() {
  try {
    return join(app.getPath('documents'), 'HZ Life OS');
  } catch {
    return join(app.getPath('home'), 'HZ Life OS');
  }
}

function safeScopeFolder(scope) {
  if (typeof scope !== 'string' || !scope || scope.length > 254) throw new Error('معرّف مساحة غير صالح');
  const cleaned = scope.replace(/[^a-zA-Z0-9@._-]+/g, '_').replace(/^\.+/, '').slice(0, 96);
  return cleaned || 'local';
}

function legacyRootFor(scope) {
  return join(app.getPath('userData'), 'Vault', createHash('sha256').update(scope).digest('hex'));
}

async function loadVaultBase() {
  if (cachedVaultBase !== null) return cachedVaultBase;
  try {
    const raw = JSON.parse(await fs.readFile(vaultConfigFile(), 'utf8'));
    if (typeof raw?.base === 'string' && raw.base.trim()) {
      cachedVaultBase = raw.base.trim();
      return cachedVaultBase;
    }
  } catch {}
  cachedVaultBase = '';
  return cachedVaultBase;
}

async function copyDirRecursive(src, dst) {
  await fs.mkdir(dst, { recursive: true, mode: 0o700 });
  const entries = await fs.readdir(src, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(from, to);
    } else if (entry.isFile()) {
      try {
        await fs.copyFile(from, to, fs.constants.COPYFILE_EXCL);
      } catch {}
    }
  }
}

async function rootFor(scope) {
  const custom = await loadVaultBase();
  const base = custom || defaultVaultBase();
  const target = join(base, safeScopeFolder(scope));
  const targetExists = await fs.stat(target).then(() => true).catch(() => false);
  if (!targetExists) {
    const legacy = legacyRootFor(scope);
    const legacyExists = await fs.stat(legacy).then(() => true).catch(() => false);
    if (legacyExists) {
      await copyDirRecursive(legacy, target).catch(() => {});
    }
  }
  return target;
}

async function configureAutostart(enabled, hidden) {
  const execPath = process.env.APPIMAGE || process.execPath;
  if (process.platform === 'linux') {
    const autostartDir = join(app.getPath('home'), '.config', 'autostart');
    const desktopFile = join(autostartDir, 'hz-life-os.desktop');
    if (!enabled) {
      await fs.rm(desktopFile, { force: true }).catch(() => {});
      return;
    }
    await fs.mkdir(autostartDir, { recursive: true });
    const execLine = hidden ? `"${execPath}" --hidden` : `"${execPath}"`;
    const content = [
      '[Desktop Entry]',
      'Type=Application',
      'Name=HZ Life OS',
      'Comment=Personal Life OS',
      `Exec=${execLine}`,
      'Icon=io.github.hassanhozayen38_stack.HZLifeOS',
      'Terminal=false',
      'X-GNOME-Autostart-enabled=true',
      '',
    ].join('\n');
    await fs.writeFile(desktopFile, content, 'utf8');
    return;
  }
  app.setLoginItemSettings({
    openAtLogin: Boolean(enabled),
    openAsHidden: Boolean(hidden),
    args: hidden ? ['--hidden'] : [],
  });
}

function absolute(root, file) {
  if (typeof file !== 'string' || file.length > 240 || /[\\\u0000-\u001f]/.test(file) ||
      file.split('/').some(part => !part || part.startsWith('.'))) throw new Error('مسار غير صالح');
  const path = resolve(root, file);
  if (!path.startsWith(root + sep)) throw new Error('مسار غير صالح');
  return path;
}

async function checkedPath(root, path) {
  const full = absolute(root, path);
  let directory = dirname(full);
  while (directory.startsWith(root)) {
    const stat = await fs.lstat(directory).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (stat?.isSymbolicLink()) throw new Error('الروابط الرمزية غير مدعومة داخل ملفات Markdown');
    if (directory === root) break;
    directory = dirname(directory);
  }
  const stat = await fs.lstat(full).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (stat?.isSymbolicLink()) throw new Error('الروابط الرمزية غير مدعومة داخل ملفات Markdown');
  return full;
}

const isAttachment = path => /^Attachments\/crop-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.jpg$/.test(path);

async function listVault(root, prefix = '') {
  const directory = prefix ? absolute(root, prefix.slice(0, -1)) : root;
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = prefix + entry.name;
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) files.push(...await listVault(root, path + '/'));
    else if (entry.isFile() && (entry.name.endsWith('.md') || isAttachment(path))) files.push({ path, text: await fs.readFile(absolute(root, path), isAttachment(path) ? 'base64' : 'utf8') });
  }
  return files;
}

async function atomicWrite(path, contents) {
  const temporary = join(dirname(path), '.hz-' + randomUUID());
  await fs.mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try {
    await fs.writeFile(temporary, contents, { mode: 0o600, flag: 'wx' });
    await fs.rename(temporary, path);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

async function writeVault(root, changes) {
  const current = new Map((await listVault(root)).map(file => [file.path, file.text]));
  for (const { before, after } of changes) {
    if ((before && current.get(before.path) !== before.text) ||
        (after && after.path !== before?.path && current.has(after.path))) {
      throw new Error('تغيّر الملف محليًا. ستُعاد القراءة.');
    }
  }
  for (const { before, after } of changes) {
    if (after) await atomicWrite(await checkedPath(root, after.path), isAttachment(after.path) ? Buffer.from(after.text, 'base64') : after.text);
    if (before && before.path !== after?.path) await fs.unlink(await checkedPath(root, before.path));
  }
}

function showWindow() {
  if (!win) createWindow();
  win.show();
  win.focus();
}

function openItem(appName, item) {
  if (!appNames.has(appName)) return;
  deepLink = { appName, item };
  showWindow();
  win.webContents.send('hz.open-item', appName, item);
}

function showSystemNotification(title, body, onClick) {
  if (!Notification.isSupported()) return undefined;
  const notification = new Notification({ title, body, icon });
  liveNotifications.add(notification);
  const release = () => liveNotifications.delete(notification);
  notification.on('close', release);
  notification.on('click', () => {
    release();
    onClick?.();
  });
  notification.show();
  return notification;
}

const reminderScheduler = createReminderScheduler({
  deliver: item => showSystemNotification(item.title, 'HZ Life OS', () => openItem(item.app, item.item)),
});

function applyReminders(scope, reminders) {
  reminderScheduler.apply(scope, reminders);
}

function makeTray() {
  try {
    tray = new Tray(icon);
    tray.setToolTip('HZ Life OS');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'فتح HZ Life OS', click: showWindow },
      { type: 'separator' },
      { label: 'خروج', click: () => app.quit() },
    ]));
    tray.on('click', showWindow);
  } catch { keepInTray = false; }
}

function createWindow(show = true) {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 390, minHeight: 580, title: 'HZ Life OS', icon,
    show,
    autoHideMenuBar: true, backgroundColor: '#090e1a',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(origin + '/')) {
      event.preventDefault();
      if (url.startsWith('https://')) void shell.openExternal(url);
    }
  });
  win.on('close', event => {
    if (!quitting && keepInTray && tray) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => { win = undefined; });
  void win.loadURL(origin + '/');
}

async function handle(operation, payload) {
  const accountFile = join(app.getPath('userData'), 'google-session');
  switch (operation) {
    case 'vault.list': return listVault(await rootFor(payload.scope));
    case 'vault.write': return writeVault(await rootFor(payload.scope), payload.changes);
    case 'vault.open': {
      const folder = await rootFor(payload.scope);
      await fs.mkdir(folder, { recursive: true, mode: 0o700 });
      const error = await shell.openPath(folder);
      if (error) throw new Error(error);
      return;
    }
    case 'vault.path.get': {
      const custom = await loadVaultBase();
      const folder = await rootFor(payload.scope);
      return { path: folder, base: custom || defaultVaultBase(), isCustom: Boolean(custom) };
    }
    case 'vault.path.choose': {
      const result = await dialog.showOpenDialog(win, {
        title: 'اختر مجلد حفظ ملفات Markdown',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !result.filePaths?.[0]) return null;
      const oldFolder = await rootFor(payload.scope);
      const nextBase = result.filePaths[0];
      cachedVaultBase = nextBase;
      await atomicWrite(vaultConfigFile(), JSON.stringify({ base: nextBase }));
      const nextFolder = await rootFor(payload.scope);
      if (oldFolder !== nextFolder) {
        const hasOld = await fs.stat(oldFolder).then(() => true).catch(() => false);
        if (hasOld) await copyDirRecursive(oldFolder, nextFolder).catch(() => {});
      }
      return { path: nextFolder, base: nextBase, isCustom: true };
    }
    case 'vault.path.reset': {
      const oldFolder = await rootFor(payload.scope);
      cachedVaultBase = '';
      await fs.rm(vaultConfigFile(), { force: true }).catch(() => {});
      const nextFolder = await rootFor(payload.scope);
      if (oldFolder !== nextFolder) {
        const hasOld = await fs.stat(oldFolder).then(() => true).catch(() => false);
        if (hasOld) await copyDirRecursive(oldFolder, nextFolder).catch(() => {});
      }
      return { path: nextFolder, base: defaultVaultBase(), isCustom: false };
    }
    case 'system.autostart': {
      await configureAutostart(Boolean(payload?.enabled), Boolean(payload?.hidden));
      return { enabled: Boolean(payload?.enabled), hidden: Boolean(payload?.hidden) };
    }
    case 'google.session.get':
      try {
        return JSON.parse(safeStorage.decryptString(await fs.readFile(accountFile)));
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw new Error('تعذر قراءة جلسة Google من مخزن النظام');
      }
    case 'google.session.set':
      if (!safeStorage.isEncryptionAvailable() ||
          (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
        throw new Error('تعذّر حفظ جلسة Google في مخزن الأسرار الآمن للنظام');
      }
      return atomicWrite(accountFile, safeStorage.encryptString(JSON.stringify(payload)));
    case 'google.session.clear':
      await fs.unlink(accountFile).catch(() => {});
      return { cleared: true };
    case 'browser.open': {
      const url = new URL(payload.url);
      if (url.origin !== 'https://accounts.google.com') throw new Error('رابط Google غير صالح');
      return shell.openExternal(url.href);
    }
    case 'updates.info': return { version: app.getVersion() };
    case 'updates.status': return nativeUpdate.getStatus();
    case 'updates.install': {
      const result = await nativeUpdate.install(payload, app.getVersion());
      setTimeout(() => app.quit(), 650);
      return result;
    }
    case 'notifications.status': return { enabled: Notification.isSupported() };
    case 'notifications.test':
      if (!Notification.isSupported()) throw new Error('إشعارات النظام غير متاحة');
      showSystemNotification('إشعار تجريبي من HZ Life OS', 'تنبيهات التطبيق شغّالة على الجهاز', showWindow);
      return;
    case 'system.clear': return applyReminders('local', []);
    case 'system.fullscreen': win?.setFullScreen(Boolean(payload.active)); return;
    case 'system.icon': {
      if (typeof payload?.png === 'string' && payload.png.startsWith('data:image/png;base64,')) {
        try {
          const img = nativeImage.createFromDataURL(payload.png);
          if (!img.isEmpty()) {
            win?.setIcon(img);
            tray?.setImage(img.resize({ width: 24, height: 24 }));
          }
        } catch {}
      }
      return;
    }
    case 'system.update':
      keepInTray = Boolean(payload.tray);
      applyReminders(payload.scope, payload.reminders);
      if (deepLink) {
        win?.webContents.send('hz.open-item', deepLink.appName, deepLink.item);
        deepLink = undefined;
      }
      return;
    case 'export.text': {
      const result = await dialog.showSaveDialog(win, { defaultPath: basename(payload.name) });
      if (!result.canceled && result.filePath) await atomicWrite(result.filePath, payload.type === 'image/jpeg' ? Buffer.from(payload.text, 'base64') : payload.text);
      return;
    }
    default: throw new Error('إجراء نظام غير مدعوم');
  }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => {
    quitting = true;
    if (watchdog) clearInterval(watchdog);
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(async () => {
    if (process.platform === 'win32') await registerWindowsNotifications().catch(error => console.warn(error.message));
    powerMonitor.on('resume', () => reminderScheduler.resync());
    powerMonitor.on('unlock-screen', () => reminderScheduler.resync());
    watchdog = setInterval(() => reminderScheduler.resync(), 60_000);
    protocol.handle('hzlife', async request => {
      const url = new URL(request.url);
      if (url.hostname !== 'app') return new Response('Not found', { status: 404 });
      try {
        const path = absolute(webRoot, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).slice(1));
        return net.fetch(pathToFileURL(path).href);
      } catch { return new Response('Not found', { status: 404 }); }
    });
    ipcMain.handle('hz.native', (event, operation, payload) => {
      if (!event.senderFrame || event.senderFrame.parent || !event.senderFrame.url.startsWith(origin + '/')) {
        throw new Error('رفض طلب خارج واجهة التطبيق');
      }
      if (operation === 'updates.install') return handle(operation, payload);
      const next = serial.then(() => handle(operation, payload));
      serial = next.catch(() => {});
      return next;
    });
    makeTray();
    createWindow(!startHiddenArg);
    win.webContents.once('did-finish-load', () => void nativeUpdate.acknowledgeWindowsUpdate().catch(() => {}));
  });
}
