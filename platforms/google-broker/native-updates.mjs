import { createHash } from 'node:crypto';

const platforms = {
  android: ['apk', 'android'],
  linux: ['flatpak', 'linux-x86_64'],
  windows: ['zip', 'windows-x64'],
};
export const versionPattern = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const digestPattern = /^[a-f0-9]{64}$/;
const validSize = value => Number.isSafeInteger(value) && value > 0 && value <= 500_000_000;
const storage = 'storage.googleapis.com';
const hashed = value => createHash('sha256').update(value).digest('hex');
const escape = value => encodeURIComponent(value).replace(/[!'()*]/g, letter => '%' + letter.charCodeAt(0).toString(16).toUpperCase());
const problem = (statusCode, message) => Object.assign(new Error(message), { statusCode });

export function compareVersions(left, right) {
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function validateRelease(platform, release) {
  if (!Object.hasOwn(platforms, platform) || !release || !versionPattern.test(release.version ?? '') ||
      !digestPattern.test(release.sha256 ?? '') || !validSize(release.size) || !/^\d{1,22}$/.test(release.generation ?? '')) return null;
  const [ext, target] = platforms[platform];
  const name = `HZ-Life-OS-${target}-${release.version}.${ext}`;
  return { version: release.version, size: release.size, sha256: release.sha256, generation: release.generation, name };
}

// V4 lets the device fetch one immutable GCS generation without proxying the installer through Cloud Run.
export async function signedArtifact({ bucket, object, generation, email, sign, now = new Date() }) {
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const scope = `${timestamp.slice(0, 8)}/auto/storage/goog4_request`;
  const path = '/' + [bucket, ...object.split('/')].map(escape).join('/');
  const query = Object.entries({
    'X-Goog-Algorithm': 'GOOG4-RSA-SHA256', 'X-Goog-Credential': `${email}/${scope}`,
    'X-Goog-Date': timestamp, 'X-Goog-Expires': '600', 'X-Goog-SignedHeaders': 'host', generation,
  }).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, value]) => `${escape(name)}=${escape(value)}`).join('&');
  const canonical = `GET\n${path}\n${query}\nhost:${storage}\n\nhost\nUNSIGNED-PAYLOAD`;
  const signature = await sign(`GOOG4-RSA-SHA256\n${timestamp}\n${scope}\n${hashed(canonical)}`, email);
  return `https://${storage}${path}?${query}&X-Goog-Signature=${Buffer.from(signature, 'base64').toString('hex')}`;
}

export function createNativeUpdates({ bucket, auth }) {
  const cache = new Map();
  const object = (platform, extension) => `native/${platform}/latest.${extension}`;

  async function latest(platform) {
    const old = cache.get(platform);
    if (old && old.expires > Date.now()) return old.result;
    const metadata = `${platform}/latest.json`;
    const path = encodeURIComponent('native/' + metadata);
    let data;
    try {
      const response = await auth.request({ url: `https://${storage}/storage/v1/b/${bucket}/o/${path}?alt=media`, timeout: 7_000 });
      data = response.data;
    } catch (error) {
      if (error.response?.status !== 404) throw problem(503, 'تعذّر فحص الإصدارات الآن.');
      return null;
    }
    let release = validateRelease(platform, data);
    if (release) {
      const extension = platforms[platform][0];
      try {
        const encoded = encodeURIComponent(object(platform, extension));
        const { data: asset } = await auth.request({ url: `https://${storage}/storage/v1/b/${bucket}/o/${encoded}?generation=${release.generation}&fields=size,generation`, timeout: 7_000 });
        if (asset.generation !== release.generation || Number(asset.size) !== release.size) release = null;
      } catch (error) {
        if (error.response?.status !== 404) throw problem(503, 'تعذّر فحص حزمة التحديث الآن.');
        release = null;
      }
    }
    cache.set(platform, { result: release, expires: Date.now() + 30_000 });
    return release;
  }

  return async (body, signDownload) => {
    const { platform, version } = body;
    if (!Object.hasOwn(platforms, platform) || !versionPattern.test(version ?? '')) throw problem(400, 'بيانات الإصدار غير صالحة.');
    if (!bucket) throw problem(503, 'خدمة تحديث التطبيقات غير متاحة حاليًا.');
    const release = await latest(platform);
    if (!release || compareVersions(release.version, version) <= 0) return { update: null };
    const { generation, ...update } = release;
    if (!signDownload) return { update };
    if (body.target !== release.version) throw problem(409, 'فيه إصدار أحدث. افحص التحديثات مرة تانية.');
    try {
      const { client_email: email } = await auth.getCredentials();
      const url = await signedArtifact({ bucket, object: object(platform, platforms[platform][0]),
        generation, email, sign: (value, account) => auth.sign(value, account) });
      return { update: { ...update, url, bucket } };
    } catch {
      throw problem(503, 'تعذّر تجهيز رابط تنزيل التحديث.');
    }
  };
}
