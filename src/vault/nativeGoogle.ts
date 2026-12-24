import { decodeBase64, encodeBase64, isAttachmentPath, decodeRecord, indexFiles, sameFile, type VaultFile } from './markdown';
import { nativeRequest } from './platform';
import { webRpc, type GoogleAccount } from './google';
import { clearDriveCache, readDriveCache, syncDriveEntries, writeDriveCache, type DriveFileMeta } from './driveCache';
import type { VaultTarget } from './vault';

interface NativeSession {
  account: GoogleAccount;
  refreshToken: string;
}

const DEFAULT_GOOGLE_BROKER_URL = 'https://hz-life-os-992900006219.us-central1.run.app';
const broker = ((import.meta.env.VITE_GOOGLE_BROKER_URL as string | undefined)?.trim() || DEFAULT_GOOGLE_BROKER_URL).replace(/\/$/, '');
export const nativeGoogleConfigured = Boolean(broker);
let access: { account: string; token: string; expires: number } | undefined;
const tokenInFlight = new Map<string, Promise<string>>();
const folderCache = new Map<string, string>();

export function invalidateAccessToken(account?: string) {
  if (!account || access?.account === account) access = undefined;
}

async function brokerRequest<T>(path: string, data: unknown): Promise<T> {
  const shared = window.hzGoogle?.shared && window.hzGoogle.account;
  if (shared) return webRpc<T>('shared.broker', shared.id, { path, data });
  const endpoint = window.hzGoogle?.cloud ? window.location.origin : broker;
  if (!endpoint || !endpoint.startsWith('https://')) throw new Error('خدمة تفويض Google غير مهيأة في هذا الإصدار');
  const response = await fetch(endpoint + path, {
    method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const text = await response.text();
  let result: { error?: string } | undefined;
  if (text) {
    try { result = JSON.parse(text); } catch { result = undefined; }
  }
  if (!response.ok) {
    const message = result?.error || (response.status === 401
      ? 'انتهت جلسة تسجيل الدخول. أعد فتح التطبيق أو جدّد الربط.'
      : 'تعذر تفويض Google (' + response.status + ')');
    throw Object.assign(new Error(message), { status: response.status });
  }
  return (result ?? {}) as T;
}

async function authedBrokerRequest<T>(account: string, path: string, data: Record<string, unknown>, retried = false): Promise<T> {
  try {
    return await brokerRequest<T>(path, { ...data, accessToken: await tokenFor(account) });
  } catch (error) {
    if (!retried && (error as Error & { status?: number }).status === 401) {
      invalidateAccessToken(account);
      return authedBrokerRequest<T>(account, path, data, true);
    }
    throw error;
  }
}

const readSession = () => nativeRequest<NativeSession | null>('google.session.get');

export async function nativeGoogleAccount() {
  return (await readSession())?.account;
}

function waitPollInterval(ms: number) {
  return new Promise<void>(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      window.removeEventListener('focus', finish);
      document.removeEventListener('visibilitychange', onVisible);
      resolve();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') finish();
    };
    const timer = window.setTimeout(finish, ms);
    window.addEventListener('focus', finish);
    document.addEventListener('visibilitychange', onVisible);
  });
}

export async function connectNativeGoogle(): Promise<GoogleAccount | undefined> {
  const { authorizationUrl, ticket, secret } = await brokerRequest<{
    authorizationUrl: string; ticket: string; secret: string;
  }>('/oauth/start', {});
  await nativeRequest('browser.open', { url: authorizationUrl });
  const expires = Date.now() + 5 * 60_000;
  while (Date.now() < expires) {
    try {
      const result = await brokerRequest<{
        status: 'pending' | 'cancelled' | 'authorized';
        session?: NativeSession;
        accessToken?: string;
        expiresIn?: number;
      }>('/oauth/poll', { ticket, secret });
      if (result.status === 'cancelled') return;
      if (result.status === 'authorized' && result.session?.refreshToken) {
        await nativeRequest('google.session.set', result.session);
        invalidateAccessToken();
        access = result.accessToken
          ? { account: result.session.account.id, token: result.accessToken, expires: Date.now() + (result.expiresIn ?? 300) * 1000 }
          : undefined;
        return result.session.account;
      }
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      // Only abort when the broker explicitly rejects/expires the ticket; survive Android background network pauses.
      if (status === 400 || status === 401 || status === 403) throw error;
    }
    await waitPollInterval(2500);
  }
  return undefined;
}

async function tokenFor(account: string) {
  if (access?.account === account && access.expires > Date.now() + 90_000) return access.token;
  const existing = tokenInFlight.get(account);
  if (existing) return existing;
  const pending = (async () => {
    let refreshed: { accessToken: string; expiresIn: number };
    if (window.hzGoogle?.cloud) {
      refreshed = await brokerRequest('/web/access', { account });
    } else if (window.hzGoogle?.shared) {
      refreshed = await webRpc('shared.access', account);
    } else {
      const saved = await readSession();
      if (!saved || saved.account.id !== account) throw new Error('تغيّر الحساب النشط. أعد فتح المساحة.');
      refreshed = await brokerRequest('/oauth/refresh', { refreshToken: saved.refreshToken });
    }
    access = { account, token: refreshed.accessToken, expires: Date.now() + refreshed.expiresIn * 1000 };
    return access.token;
  })().finally(() => { tokenInFlight.delete(account); });
  tokenInFlight.set(account, pending);
  return pending;
}

export type UpdatePlatform = 'android' | 'linux' | 'windows';
export interface NativeRelease {
  version: string;
  name: string;
  sha256: string;
  size: number;
  url?: string;
}

export async function nativeUpdate(account: string, platform: UpdatePlatform, version: string, target?: string) {
  return authedBrokerRequest<{ update: NativeRelease | null }>(account, target ? '/native/updates/download' : '/native/updates/check', {
    platform, version, target,
  });
}

async function driveRequest(account: string, path: string, query?: Record<string, string>, options?: RequestInit, retried = false): Promise<Response> {
  const url = new URL('https://www.googleapis.com' + path);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const token = await tokenFor(account);
  const headers = new Headers(options?.headers);
  headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401 && !retried) {
    invalidateAccessToken(account);
    return driveRequest(account, path, query, options, true);
  }
  if (response.status === 412) throw new Error('تغيّر ملف Drive أثناء المزامنة. ستُعاد المحاولة.');
  if (!response.ok) throw Object.assign(new Error('تعذر تنفيذ طلب Google (' + response.status + ')'), { status: response.status });
  return response;
}

async function pages<T>(account: string, path: string, query: Record<string, string>, field: string) {
  let pageToken: string | undefined;
  const all: T[] = [];
  do {
    const response = await driveRequest(account, path, { ...query, ...(pageToken ? { pageToken } : {}) });
    const result = await response.json();
    all.push(...(result[field] ?? []));
    pageToken = result.nextPageToken;
  } while (pageToken);
  return all;
}

const folderRole = 'hz-life-os-markdown-v1';
const photoRole = 'hz-life-os-journal-photo-v1';
const folderMime = 'application/vnd.google-apps.folder';
const filePath = '/drive/v3/files';

async function folder(account: string) {
  const cached = folderCache.get(account);
  if (cached) return cached;
  const matches = await pages<{ id: string }>(account, filePath, {
    q: `trashed = false and mimeType = '${folderMime}' and appProperties has { key='hzRole' and value='${folderRole}' }`,
    fields: 'files(id),nextPageToken', orderBy: 'createdTime',
  }, 'files');
  if (matches.length > 1) throw new Error('يوجد أكثر من مجلد HZ Life OS في Drive. يلزم تسوية المجلدات.');
  if (matches.length) {
    folderCache.set(account, matches[0].id);
    return matches[0].id;
  }
  const generated = await driveRequest(account, filePath + '/generateIds', { count: '1', space: 'drive', type: 'files' });
  const { ids: [candidate] } = await generated.json();
  const { id } = await authedBrokerRequest<{ id: string }>(account, '/vault/folder', { candidate });
  try {
    await driveRequest(account, filePath, { fields: 'id' }, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, name: 'HZ Life OS', mimeType: folderMime, appProperties: { hzRole: folderRole } }),
    });
  } catch (error) {
    if ((error as Error & { status?: number }).status !== 409) throw error;
    const response = await driveRequest(account, filePath + '/' + id, { fields: 'mimeType,trashed,appProperties' });
    const metadata = await response.json();
    if (metadata.trashed || metadata.mimeType !== folderMime || metadata.appProperties?.hzRole !== folderRole) throw error;
  }
  folderCache.set(account, id);
  return id;
}

async function getFiles(account: string, root: string) {
  const [metadata, cached] = await Promise.all([
    pages<{ id: string; name: string; version?: string; md5Checksum?: string; appProperties?: { hzDirectory?: string; hzRole?: string } }>(account, filePath, {
      q: `'${root}' in parents and trashed = false`,
      fields: 'files(id,name,appProperties,version,md5Checksum),nextPageToken',
      pageSize: '1000',
    }, 'files'),
    readDriveCache(account),
  ]);
  const valid: DriveFileMeta[] = [];
  for (const item of metadata) {
    if (item.appProperties?.hzRole === photoRole) continue;
    const directory = item.appProperties?.hzDirectory;
    const path = directory ? directory + '/' + item.name : item.name;
    const image = isAttachmentPath(path);
    if (!image && !path.endsWith('.md')) continue;
    valid.push({
      id: item.id,
      path,
      version: item.version !== undefined ? String(item.version) : undefined,
      md5Checksum: item.md5Checksum,
      image,
    });
  }
  const { files, entries } = await syncDriveEntries(valid, cached, async item => {
    const response = await driveRequest(account, filePath + '/' + item.id, { alt: 'media' });
    return {
      etag: response.headers.get('etag') ?? undefined,
      text: item.image ? encodeBase64(await response.arrayBuffer()) : await response.text(),
    };
  }, 8);
  void writeDriveCache(account, entries);
  return files;
}

function multipartFile(metadata: object, mime: string, value: BlobPart, headers = new Headers()) {
  const boundary = 'hz_' + crypto.randomUUID();
  headers.set('Content-Type', 'multipart/related; boundary=' + boundary);
  const prefix = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
    + JSON.stringify(metadata) + '\r\n--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n';
  return { headers, body: new Blob([prefix, value, '\r\n--' + boundary + '--']) };
}

export async function nativeGoogleRpc(operation: string, account: string, payload: unknown, signal?: AbortSignal): Promise<unknown> {
  if (operation === 'photos.begin' || operation === 'photos.status' || operation === 'photos.end' || operation === 'photos.import') {
    if (operation === 'photos.import') {
      const image = await authedBrokerRequest<{ name: string; mime: string; data: string }>(account, '/photos/selection', { sessionId: payload });
      const driveFileId = await nativeGoogleRpc('drive.photo.upload', account, image);
      return { driveFileId, label: image.name };
    }
    return authedBrokerRequest(account, '/photos/' + operation.slice(7), { sessionId: payload });
  }
  if (operation === 'drive.list') {
    try {
      return (await getFiles(account, await folder(account))).map(result => result.file);
    } catch (error) {
      if ((error as Error & { status?: number }).status === 404 && folderCache.has(account)) {
        folderCache.delete(account);
        return (await getFiles(account, await folder(account))).map(result => result.file);
      }
      throw error;
    }
  }
  if (operation === 'drive.write') {
    const root = await folder(account);
    const current = new Map((await getFiles(account, root)).map(item => [decodeRecord(item.file).key, item]));
    const changes = payload as Parameters<VaultTarget['write']>[0];
    indexFiles(changes.flatMap(change => change.after ? [change.after] : []));
    for (const change of changes) {
      if (!sameFile(current.get(change.key)?.file, change.before)) {
        clearDriveCache(account);
        throw new Error('تغيّر ملف Drive أثناء المزامنة. ستُعاد المحاولة.');
      }
    }
    const entries = { ...(await readDriveCache(account)) };
    try {
      for (const { key, after } of changes) {
        const existing = current.get(key);
        const headers = new Headers();
        if (existing?.etag) headers.set('If-Match', existing.etag);
        if (!after) {
          headers.set('Content-Type', 'application/json');
          await driveRequest(account, filePath + '/' + existing!.id, {}, { method: 'PATCH', headers, body: '{"trashed":true}' });
          delete entries[existing!.id];
          continue;
        }
        const parts = after.path.split('/');
        const name = parts.pop()!;
        const image = isAttachmentPath(after.path);
        const mimeType = image ? 'image/jpeg' : 'text/markdown';
        const meta = { name, mimeType, appProperties: { hzDirectory: parts.join('/') || null }, ...(existing ? {} : { parents: [root] }) };
        const response = await driveRequest(account, '/upload' + filePath + (existing ? '/' + existing.id : ''),
          { uploadType: 'multipart', fields: 'id,version,md5Checksum' },
          { method: existing ? 'PATCH' : 'POST', ...multipartFile(meta, mimeType, image ? decodeBase64(after.text) : after.text, headers) });
        const saved = await response.json() as { id?: string; version?: string | number; md5Checksum?: string };
        const id = saved.id ?? existing?.id;
        if (id && saved.version !== undefined) {
          entries[id] = {
            id,
            path: after.path,
            version: String(saved.version),
            md5Checksum: saved.md5Checksum,
            etag: response.headers.get('etag') ?? undefined,
            text: after.text,
          };
        } else if (id) {
          delete entries[id];
        }
      }
      void writeDriveCache(account, entries);
    } catch (error) {
      clearDriveCache(account);
      throw error;
    }
    return true;
  }
  if (operation === 'drive.photo.upload') {
    const { name, mime, data } = payload as { name: string; mime: string; data: string };
    const photoName = (name || 'Journal photo').slice(0, 160).replace(/\.[^.]+$/, '') + '.' + mime.slice(6);
    const meta = { name: photoName, mimeType: mime, appProperties: { hzRole: photoRole }, parents: [await folder(account)] };
    const response = await driveRequest(account, '/upload' + filePath, { uploadType: 'multipart', fields: 'id' },
      { method: 'POST', ...multipartFile(meta, mime, decodeBase64(data)) });
    return (await response.json()).id;
  }
  if (operation === 'drive.photo.read') {
    const path = filePath + '/' + encodeURIComponent(String(payload));
    const options = { cache: 'no-store', signal } as const;
    const metadata = await (await driveRequest(account, path, { fields: 'mimeType,size,appProperties,trashed' }, options)).json();
    if (metadata.trashed || metadata.appProperties?.hzRole !== photoRole || !/^image\/(?:webp|jpeg|png)$/.test(metadata.mimeType) ||
        !Number(metadata.size) || Number(metadata.size) > 2_100_000) throw new Error('صورة التدوينة غير متاحة');
    const response = await driveRequest(account, path, { alt: 'media' }, options);
    return new Blob([await response.arrayBuffer()], { type: metadata.mimeType });
  }
  if (operation === 'calendar.birthday') {
    return authedBrokerRequest(account, '/calendar/birthday', { contact: payload });
  }
  if (operation === 'contacts.list') {
    return authedBrokerRequest(account, '/contacts/list', {});
  }
  if (operation === 'contacts.upsert') {
    return authedBrokerRequest(account, '/contacts/upsert', { contact: payload });
  }
  if (operation === 'devices.heartbeat') {
    return authedBrokerRequest(account, '/devices/heartbeat', payload as Record<string, unknown>);
  }
  if (operation === 'devices.list') {
    return authedBrokerRequest(account, '/devices/list', {});
  }
  if (operation === 'devices.revoke') {
    return authedBrokerRequest(account, '/devices/revoke', { deviceId: (payload as { deviceId: string }).deviceId });
  }
  if (operation === 'calendar.list') {
    const { start, end } = payload as { start: string; end: string };
    return pages(account, '/calendar/v3/calendars/primary/events', {
      timeMin: start, timeMax: end, singleEvents: 'true', maxResults: '250',
      fields: 'nextPageToken,items(id,summary,start,end,location,status)',
    }, 'items');
  }
  if (operation === 'drive.pdf' || operation === 'drive.range') {
    const { id, resourceKey, begin, end } = payload as { id: string; resourceKey?: string; begin: number; end: number };
    if (!/^[A-Za-z0-9_-]{12,150}$/.test(id) || (resourceKey && !/^[A-Za-z0-9_-]{1,200}$/.test(resourceKey))) {
      throw new Error('رابط PDF غير صالح');
    }
    const headers = new Headers();
    if (resourceKey) headers.set('X-Goog-Drive-Resource-Keys', id + '/' + resourceKey);
    const path = filePath + '/' + id;
    const options = { headers, cache: 'no-store', signal } as const;
    if (operation === 'drive.pdf') {
      const response = await driveRequest(account, path, { fields: 'mimeType,size,trashed,capabilities(canDownload)' }, options);
      const metadata = await response.json();
      if (metadata.trashed || metadata.mimeType !== 'application/pdf' || metadata.capabilities?.canDownload === false || !Number(metadata.size)) {
        throw new Error('لا يمكن قراءة ملف PDF بهذا الحساب');
      }
      return { size: Number(metadata.size) };
    }
    if (!Number.isSafeInteger(begin) || !Number.isSafeInteger(end) ||
        begin < 0 || end <= begin || end - begin > 262144) throw new Error('نطاق PDF غير صالح');
    headers.set('Range', `bytes=${begin}-${end - 1}`);
    const response = await driveRequest(account, path, { alt: 'media' }, options);
    if (response.status !== 206) throw new Error('تعذر جلب نطاق PDF من Drive');
    return new Uint8Array(await response.arrayBuffer());
  }
  if (operation === 'drive.picker') {
    const config = await authedBrokerRequest<{ projectNumber: string; developerKey: string }>(account, '/picker', {});
    return { token: await tokenFor(account), ...config };
  }
  if (operation === 'covers.search' || operation === 'covers.select') {
    return authedBrokerRequest(account, operation === 'covers.search' ? '/covers/search' : '/covers/select', {
      value: payload,
    });
  }
  throw new Error('إجراء Google غير مدعوم');
}
