import { createHash } from 'node:crypto';

const VALID_PLATFORMS = new Set(['Web', 'Apps Script', 'Linux', 'Windows', 'macOS', 'Android']);
const VALID_DEVICE_ID = /^[A-Za-z0-9._-]{6,100}$/;

function docKey(accountId, deviceId) {
  return createHash('sha256').update(`${accountId}:${deviceId}`).digest('hex');
}

function cleanPlatform(value) {
  return VALID_PLATFORMS.has(value) ? value : 'Web';
}

function cleanName(value, platform) {
  const text = typeof value === 'string' ? value.trim().slice(0, 80) : '';
  return text || platform;
}

export function createDeviceRegistry({ db, sessions }) {
  const collection = db.collection('hzAuthorizedDevices');

  return {
    async heartbeat(account, payload = {}, webSessionKey) {
      const deviceId = typeof payload?.deviceId === 'string' ? payload.deviceId.trim() : '';
      if (!VALID_DEVICE_ID.test(deviceId)) {
        throw Object.assign(new Error('معرّف الجهاز غير صالح'), { statusCode: 400 });
      }
      const platform = cleanPlatform(payload.platform);
      const name = cleanName(payload.name, platform);
      const ref = collection.doc(docKey(account.id, deviceId));
      const existing = (await ref.get()).data();
      if (existing && existing.revoked === true) {
        return { revoked: true };
      }
      const now = Date.now();
      await ref.set(
        {
          accountId: account.id,
          deviceId,
          platform,
          name,
          lastSeenMs: now,
          revoked: false,
          ...(webSessionKey ? { webSessionKey } : existing?.webSessionKey ? { webSessionKey: existing.webSessionKey } : {}),
        },
        { merge: true },
      );
      return { revoked: false, deviceId, lastSeenMs: now };
    },

    async list(account) {
      const snap = await collection.where('accountId', '==', account.id).get();
      const rows = [];
      for (const doc of snap.docs) {
        const data = doc.data();
        if (!data || data.revoked === true) continue;
        rows.push({
          id: data.deviceId,
          name: cleanName(data.name, cleanPlatform(data.platform)),
          platform: cleanPlatform(data.platform),
          lastSeenMs: Number(data.lastSeenMs) || 0,
          authorized: true,
        });
      }
      rows.sort((a, b) => b.lastSeenMs - a.lastSeenMs);
      return rows;
    },

    async revoke(account, targetDeviceId) {
      const deviceId = typeof targetDeviceId === 'string' ? targetDeviceId.trim() : '';
      if (!VALID_DEVICE_ID.test(deviceId)) {
        throw Object.assign(new Error('معرّف الجهاز غير صالح'), { statusCode: 400 });
      }
      const ref = collection.doc(docKey(account.id, deviceId));
      const existing = (await ref.get()).data();
      if (!existing || existing.accountId !== account.id) {
        return { revoked: false };
      }
      await ref.set({ revoked: true, revokedAtMs: Date.now() }, { merge: true });
      if (sessions && typeof existing.webSessionKey === 'string' && existing.webSessionKey) {
        await sessions.doc(existing.webSessionKey).delete().catch(() => {});
      }
      return { revoked: true, deviceId };
    },
  };
}
