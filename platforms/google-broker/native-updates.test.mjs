import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativeUpdates, validateRelease } from './native-updates.mjs';

function setup() {
  const published = { version: '0.10.0', sha256: 'a'.repeat(64), size: 1024, generation: '12345' };
  const auth = {
    async request({ url }) {
      if (url.endsWith('?alt=media')) return { data: published };
      return { data: { size: '1024', generation: '12345' } };
    },
    async getCredentials() { return { client_email: 'updates@example.iam.gserviceaccount.com' }; },
    async sign(value) {
      assert.match(value, /^GOOG4-RSA-SHA256\n.*\n.*\/auto\/storage\/goog4_request\n[a-f0-9]{64}$/);
      return Buffer.from('test signature').toString('base64');
    },
  };
  return { published, auth, request: createNativeUpdates({ bucket: 'release-packages', auth }) };
}

test('checks numeric versions and signs a single download tied to the selected platform and generation', async () => {
  const { request } = setup();
  const payload = { platform: 'linux', version: '0.9.7' };
  assert.equal((await request(payload, false)).update.version, '0.10.0');
  assert.deepEqual(await request({ ...payload, version: '0.10.0' }, true), { update: null });
  assert.deepEqual(await request({ ...payload, version: '1.0.0' }, false), { update: null });
  await assert.rejects(request({ ...payload, target: '0.9.8' }, true), { statusCode: 409 });
  const { update } = await request({ ...payload, target: '0.10.0' }, true);
  const url = new URL(update.url);
  assert.equal(url.href.split('?')[0], 'https://storage.googleapis.com/release-packages/native/linux/latest.flatpak');
  assert.equal(url.searchParams.get('generation'), '12345');
  assert.equal(url.searchParams.get('X-Goog-Expires'), '600');
  assert.equal(update.name, 'HZ-Life-OS-linux-x86_64-0.10.0.flatpak');
});

test('rejects an incomplete or mismatched artifact and unsupported platform', async () => {
  const { published, auth } = setup();
  assert.equal(validateRelease('android', { ...published, sha256: '' }), null);
  assert.equal(validateRelease('windows', { ...published, size: -1 }), null);
  const request = createNativeUpdates({ bucket: 'release-packages', auth: { ...auth, async request({ url }) {
    return { data: url.endsWith('?alt=media') ? published : { size: 1023, generation: '12345' } };
  } } });
  assert.deepEqual(await request({ platform: 'android', version: '0.8.0' }, false), { update: null });
  await assert.rejects(request({ platform: '__proto__', version: '0.8.0' }, false), { statusCode: 400 });
});
