const { createHash } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { lstat, readdir, readFile, realpath, rm, mkdtemp, mkdir, copyFile, writeFile } = require('node:fs/promises');
const { join, dirname, basename } = require('node:path');
const { connect } = require('node:net');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { Transform, Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const run = promisify(execFile);
const bucket = 'hz-life-os-next-native-992900006219';
const exe = 'HZ Life OS.exe';
const marker = 'resources/app/distribution-files.json';
const stagePattern = /^\.hz-life-os-update-[A-Za-z0-9]{6}$/;
const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
let busy = false;
let progress = { state: 'idle', phase: 'idle', downloaded: 0, total: 0, percent: 0 };

function setProgress(patch) {
  progress = { ...progress, ...patch };
}

function getStatus() {
  return { ...progress };
}

function compare(left, right) {
  if (!versionPattern.test(left) || !versionPattern.test(right)) throw new Error('رقم الإصدار غير صالح.');
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function validate(grant, version, platform) {
  const linux = platform === 'linux';
  const extension = linux ? 'flatpak' : 'zip';
  const name = `HZ-Life-OS-${linux ? 'linux-x86_64' : 'windows-x64'}-${grant.version}.${extension}`;
  const url = new URL(grant.url);
  if (compare(grant.version, version) <= 0 || grant.name !== name ||
      !/^[a-f0-9]{64}$/.test(grant.sha256) || !Number.isSafeInteger(grant.size) ||
      grant.size < 1 || grant.size > 500_000_000 || url.origin !== 'https://storage.googleapis.com' ||
      url.username || url.password || url.hash || !url.search ||
      url.pathname !== `/${bucket}/native/${linux ? 'linux' : 'windows'}/latest.${extension}`) {
    throw new Error('حزمة التحديث غير صالحة.');
  }
  return { version: grant.version, name, size: grant.size, sha256: grant.sha256, url: url.href };
}

function updateLinux(grant) {
  const path = join(process.env.XDG_RUNTIME_DIR || '/run/user/' + process.getuid(), 'hz-life-os-updater', 'update.sock');
  return new Promise((resolve, reject) => {
    const socket = connect(path, () => socket.write(JSON.stringify(grant) + '\n'));
    let response = '';
    let received = false;
    socket.setEncoding('utf8');
    socket.setTimeout(850_000, () => socket.destroy(new Error('انتهت مهلة تثبيت التحديث.')));
    socket.on('data', chunk => {
      response += chunk;
      if (response.length > 4096) return socket.destroy(new Error('رد خدمة التحديث غير صالح.'));
      if (!response.includes('\n')) return;
      try {
        const result = JSON.parse(response);
        received = true;
        if (result.state === 'restarting') resolve(result);
        else reject(new Error(result.error || 'تعذّر تثبيت تحديث لينكس.'));
      } catch {
        reject(new Error('رد خدمة التحديث غير صالح.'));
      }
      socket.end();
    });
    socket.on('error', error => reject(new Error(['ENOENT', 'ECONNREFUSED'].includes(error.code)
      ? 'شغّل أداة تفعيل تحديثات لينكس المرفقة بإصدار GitHub مرة واحدة.'
      : 'تعذّر الاتصال بخدمة تحديث لينكس.')));
    socket.on('close', () => { if (!received) reject(new Error('خدمة تحديث لينكس أغلقت الاتصال.')); });
  });
}

async function download(grant, destination) {
  const response = await fetch(grant.url, { redirect: 'error', signal: AbortSignal.timeout(480_000) });
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) !== grant.size) {
    throw new Error('تعذّر تنزيل حزمة ويندوز.');
  }
  let length = 0;
  setProgress({ state: 'installing', phase: 'downloading', downloaded: 0, total: grant.size, percent: 0 });
  const hash = createHash('sha256');
  const verify = new Transform({
    transform(chunk, _encoding, callback) {
      length += chunk.length;
      if (length > grant.size) return callback(new Error('حجم التحديث غير صالح.'));
      hash.update(chunk);
      setProgress({
        state: 'installing',
        phase: 'downloading',
        downloaded: length,
        total: grant.size,
        percent: Math.min(100, Math.round((length * 100) / grant.size)),
      });
      callback(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(response.body), verify, createWriteStream(destination, { flags: 'wx' }));
  setProgress({ state: 'installing', phase: 'verifying', downloaded: length, total: grant.size, percent: 100 });
  if (length !== grant.size || hash.digest('hex') !== grant.sha256) throw new Error('فشل التحقق من حزمة ويندوز.');
}

async function files(root, path = '') {
  const result = [];
  for (const entry of await readdir(join(root, path), { withFileTypes: true })) {
    const child = path ? path + '/' + entry.name : entry.name;
    if (entry.isDirectory()) result.push(...await files(root, child));
    else if (entry.isFile()) result.push(child);
    else throw new Error('مجلد التطبيق فيه روابط أو ملفات خاصة.');
  }
  return result;
}

async function verifyWindowsFolder(folder, version) {
  const packageJson = JSON.parse(await readFile(join(folder, 'resources', 'app', 'package.json'), 'utf8'));
  if (packageJson.name !== 'hz-life-os' || packageJson.version !== version) {
    throw new Error('تعذّر تأكيد إصدار حزمة ويندوز.');
  }
  const expected = new Set(JSON.parse(await readFile(join(folder, marker), 'utf8')));
  const actual = await files(folder);
  if (!expected.has(exe) || expected.size !== actual.length || actual.some(file => !expected.has(file))) {
    throw new Error('مجلد التطبيق فيه ملفات إضافية. انقل ملفاتك لمجلد تاني وحاول مجددًا.');
  }
}

const safeArchiveName = path => /^HZ-Life-OS\/(?:[^\\/:<>|"\u0000-\u001f?*]+\/)*[^\\/:<>|"\u0000-\u001f?*]*$/.test(path) &&
  path.split('/').every(part => !/[ .]$/.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));

async function updateWindows(grant, version) {
  if (basename(process.execPath) !== exe) throw new Error('شغّل النسخة المحمولة الرسمية من HZ Life OS.');
  const folder = await realpath(dirname(process.execPath));
  await verifyWindowsFolder(folder, version);
  const stage = await mkdtemp(join(dirname(folder), '.hz-life-os-update-'));
  try {
    const archive = join(stage, grant.name);
    await download(grant, archive);
    const tar = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    const options = { windowsHide: true, maxBuffer: 2 * 1024 * 1024, timeout: 120_000 };
    const { stdout } = await run(tar, ['-tf', archive], options);
    const entries = stdout.trimEnd().split(/\r?\n/);
    if (!entries.length || entries.some(path => !safeArchiveName(path)) ||
        new Set(entries.map(path => path.toLowerCase())).size !== entries.length) {
      throw new Error('محتويات حزمة ويندوز غير صالحة.');
    }
    const { stdout: types } = await run(tar, ['-tvf', archive], options);
    if (types.trimEnd().split(/\r?\n/).some(line => !/^[-d]/.test(line))) {
      throw new Error('حزمة ويندوز فيها روابط أو ملفات خاصة.');
    }
    const unpack = join(stage, 'unpack');
    await mkdir(unpack);
    await run(tar, ['-xf', archive, '-C', unpack], options);
    await rm(archive);
    await verifyWindowsFolder(join(unpack, 'HZ-Life-OS'), grant.version);

    const runtime = join(stage, 'runner');
    await mkdir(runtime);
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isFile() && (entry.name === exe || /\.(dll|dat|pak|bin)$/i.test(entry.name))) {
        await copyFile(join(folder, entry.name), join(runtime, entry.name));
      }
    }
    const code = join(runtime, 'swap.cjs');
    await copyFile(join(__dirname, 'windows-update-runner.cjs'), code);
    const child = spawn(join(runtime, exe), [code, folder, String(process.pid)], {
      stdio: 'ignore', detached: true, windowsHide: true, cwd: runtime,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    child.unref();
    return { state: 'restarting' };
  } catch (error) {
    await rm(stage, { force: true, recursive: true }).catch(() => {});
    throw error;
  }
}

async function acknowledgeWindowsUpdate() {
  if (process.platform !== 'win32') return;
  const folder = await realpath(dirname(process.execPath));
  const prefix = '--hz-update-receipt=';
  const arg = process.argv.find(value => value.startsWith(prefix));
  const stageName = arg?.slice(prefix.length);
  if (!stagePattern.test(stageName || '')) return;
  const stage = join(dirname(folder), stageName);
  if (!(await lstat(stage)).isDirectory() || (await realpath(stage)) !== stage) return;
  await writeFile(join(stage, 'ready'), 'ready', { flag: 'wx' }).catch(() => {});
  const clean = async (remaining = 24) => {
    try {
      const done = await lstat(join(stage, 'finished')).catch(error => { if (error.code !== 'ENOENT') throw error; });
      if (!done) throw new Error('Update helper is still running');
      await rm(stage, { force: true, recursive: true });
    } catch {
      if (remaining) setTimeout(() => void clean(remaining - 1), 1250).unref();
    }
  };
  void clean();
}

async function install(grant, version) {
  const target = process.platform;
  if (busy || !['linux', 'win32'].includes(target) || process.arch !== 'x64') {
    throw new Error('التحديث غير متاح دلوقتي أو فيه تحديث شغّال بالفعل.');
  }
  const verified = validate(grant, version, target);
  busy = true;
  setProgress({ state: 'installing', phase: 'downloading', downloaded: 0, total: verified.size, percent: 0 });
  try {
    const res = await (target === 'linux' ? updateLinux(verified) : updateWindows(verified, version));
    setProgress({ state: res.state || 'restarting', phase: 'restarting', downloaded: verified.size, total: verified.size, percent: 100 });
    return res;
  } catch (error) {
    setProgress({ state: 'failed', phase: 'failed' });
    throw error;
  } finally {
    busy = false;
  }
}

module.exports = { install, getStatus, acknowledgeWindowsUpdate, validate, safeArchiveName };
