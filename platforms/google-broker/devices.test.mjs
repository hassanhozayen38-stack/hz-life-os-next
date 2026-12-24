import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceRegistry } from './devices.mjs';

function memoryDb() {
  const store = new Map();
  return {
    store,
    collection(name) {
      if (!store.has(name)) store.set(name, new Map());
      const map = store.get(name);
      return {
        doc(id) {
          return {
            async get() {
              const val = map.get(id);
              return { data: () => val };
            },
            async set(data, opts) {
              const prev = opts?.merge ? map.get(id) ?? {} : {};
              map.set(id, { ...prev, ...data });
            },
            async delete() {
              map.delete(id);
            },
          };
        },
        where(field, _op, value) {
          return {
            async get() {
              const docs = [];
              for (const val of map.values()) {
                if (val[field] === value) docs.push({ data: () => val });
              }
              return { docs };
            },
          };
        },
      };
    },
  };
}

test('device registry tracks Web, Linux, and Android devices and revokes sessions cleanly', async () => {
  const db = memoryDb();
  const sessions = db.collection('hzWebSessions');
  await sessions.doc('web-session-hash').set({ value: 'encrypted' });

  const registry = createDeviceRegistry({ db, sessions });
  const account = { id: 'user@gmail.com', email: 'user@gmail.com' };

  await registry.heartbeat(account, { deviceId: 'dev-android-1', platform: 'Android', name: 'Android · HZ Life OS' });
  await registry.heartbeat(account, { deviceId: 'dev-linux-1', platform: 'Linux', name: 'Linux · Flatpak' });
  await registry.heartbeat(account, { deviceId: 'dev-web-1', platform: 'Web', name: 'Web · Cloud Run' }, 'web-session-hash');

  const initial = await registry.list(account);
  assert.equal(initial.length, 3);
  assert.deepEqual(new Set(initial.map(d => d.platform)), new Set(['Android', 'Linux', 'Web']));

  // Revoke the Web session
  const revoked = await registry.revoke(account, 'dev-web-1');
  assert.equal(revoked.revoked, true);
  assert.equal((await sessions.doc('web-session-hash').get()).data(), undefined);

  // Subsequent list excludes revoked device
  const after = await registry.list(account);
  assert.equal(after.length, 2);
  assert.ok(!after.some(d => d.id === 'dev-web-1'));

  // Subsequent heartbeat from revoked device reports revoked: true
  const hb = await registry.heartbeat(account, { deviceId: 'dev-web-1', platform: 'Web', name: 'Web · Cloud Run' });
  assert.equal(hb.revoked, true);
});
