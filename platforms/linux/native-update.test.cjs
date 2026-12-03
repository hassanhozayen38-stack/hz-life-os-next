const assert = require('node:assert/strict');
const { test } = require('node:test');
const { safeArchiveName, validate } = require('./native-update.cjs');

test('desktop only accepts newer installers from the designated platform in private Cloud Storage', () => {
  const grant = {
    version: '0.10.0', name: 'HZ-Life-OS-linux-x86_64-0.10.0.flatpak', size: 2048, sha256: 'a'.repeat(64),
    url: 'https://storage.googleapis.com/hz-life-os-next-native-992900006219/native/linux/latest.flatpak?generation=1234',
  };
  assert.deepEqual(validate(grant, '0.9.0', 'linux'), grant);
  assert.throws(() => validate(grant, '0.10.0', 'linux'));
  assert.throws(() => validate(grant, '0.9.0', 'win32'));
  assert.throws(() => validate({ ...grant, url: grant.url.replace('storage.googleapis.com', 'storage.googleapis.com.example') }, '0.9.0', 'linux'));
});

test('Windows extraction only accepts packaged paths inside the app folder', () => {
  assert.equal(safeArchiveName('HZ-Life-OS/HZ Life OS.exe'), true);
  assert.equal(safeArchiveName('HZ-Life-OS/resources/app/package.json'), true);
  for (const path of ['HZ-Life-OS/../other', 'HZ-Life-OS/file:stream', 'HZ-Life-OS/NUL.txt', 'HZ-Life-OS/out\\escape', 'elsewhere/file']) {
    assert.equal(safeArchiveName(path), false);
  }
});
