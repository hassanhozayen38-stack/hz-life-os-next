import type { CalendarEventItem } from '../types/lifeos';
import { decodeBase64, type VaultFile } from './markdown';
import { nativeRequest, platform } from './platform';
import { connectNativeGoogle, invalidateAccessToken, nativeGoogleAccount, nativeGoogleConfigured, nativeGoogleRpc } from './nativeGoogle';
import { isAppsScriptTransportError } from './syncErrors';
import type { VaultTarget } from './vault';

export interface GoogleAccount {
  id: string;
  email: string;
}
interface WebConfig {
  deploymentUrl: string;
  cloud?: boolean;
  sharedAvailable?: boolean;
  shared?: boolean;
  sharedActive?: boolean;
  linkRequired?: boolean;
  legacyRetired?: boolean;
  legacyClosed?: boolean;
  account?: GoogleAccount;
  photosPicker?: boolean;
}
interface PickerGrant {
  token: string;
  projectNumber: string;
  developerKey: string;
}
interface ScriptRunner {
  withSuccessHandler(callback: (result: unknown) => void): ScriptRunner;
  withFailureHandler(callback: (error: { message: string }) => void): ScriptRunner;
  hzRpc(operation: string, account: string, payload: unknown): void;
}
declare global {
  interface Window {
    hzGoogle?: WebConfig;
    google?: { script?: { run: ScriptRunner; host?: { origin?: string } }; picker?: Record<string, any> };
    gapi?: { load(name: string, options: { callback: () => void; onerror: () => void }): void };
  }
}

export const googleConfigured = () => platform === 'Web' ? Boolean(window.hzGoogle?.deploymentUrl) : nativeGoogleConfigured;
export const webAccount = () => window.hzGoogle?.account;
export const googleWorkspaceScope = (account?: GoogleAccount) => account
  ? account.id + (window.hzGoogle?.shared ? ':shared' : '')
  : 'local';
export const appsScriptWorkspaceUrl = (workspace: 'connect' | 'shared' | 'legacy') => {
  if (!window.hzGoogle?.sharedAvailable) return;
  const url = new URL(window.hzGoogle.deploymentUrl);
  url.searchParams.set('workspace', workspace);
  return url.href;
};
export const googlePhotosPickerAvailable = () => platform === 'Web' ? Boolean(window.hzGoogle?.photosPicker) : nativeGoogleConfigured;

export const isAppsScriptWeb = () => platform === 'Web' && Boolean(window.hzGoogle?.deploymentUrl && !window.hzGoogle?.cloud);

export function openTopUrl(url: string) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_top';
  link.rel = 'noreferrer';
  link.click();
}

export function reloadWebSession() {
  if (isAppsScriptWeb() && window.hzGoogle?.deploymentUrl) {
    openTopUrl(window.hzGoogle.deploymentUrl);
    return;
  }
  window.location.reload();
}

export function relinkWebSession() {
  const connectUrl = appsScriptWorkspaceUrl('connect');
  if (connectUrl) {
    openTopUrl(connectUrl);
    return;
  }
  if (window.hzGoogle?.cloud) {
    window.location.assign('/web/start');
    return;
  }
  reloadWebSession();
}

const WEB_RPC_TIMEOUT_MS = 45_000;

export function webRpc<T>(operation: string, account: string, payload: unknown = null): Promise<T> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.reject(new Error('افتح رابط النشر على Google Apps Script لربط الحساب'));
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(Object.assign(
        new Error('انتهت مهلة الاتصال بجلسة Google Apps Script. اضغط «تحديث الجلسة» لإعادة فتح الصفحة.'),
        { appsScriptSessionExpired: true },
      ));
    }, WEB_RPC_TIMEOUT_MS);
    runner
      .withSuccessHandler(value => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value as T);
      })
      .withFailureHandler(error => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        const raw = typeof error?.message === 'string' ? error.message.trim() : '';
        if (isAppsScriptTransportError(raw)) {
          reject(Object.assign(
            new Error('انتهت جلسة Google Apps Script بعد بقاء التبويب مفتوحًا. اضغط «تحديث الجلسة» لإعادة فتح الصفحة واستئناف المزامنة.'),
            { appsScriptSessionExpired: true },
          ));
          return;
        }
        reject(new Error(raw || 'تعذر تنفيذ طلب Google Apps Script'));
      })
      .hzRpc(operation, account, payload);
  });
}

export async function readNativeAccount() {
  if (platform === 'Web') return undefined;
  return nativeGoogleAccount();
}

export async function connectGoogle(): Promise<GoogleAccount | undefined> {
  if (platform !== 'Web') return connectNativeGoogle();
  if (window.hzGoogle?.cloud) { window.location.assign('/web/start'); return; }

  const url = window.hzGoogle?.deploymentUrl;
  if (!url) throw new Error('ربط Google متاح من رابط نشر المشروع');
  const chooser = new URL('https://accounts.google.com/AccountChooser');
  chooser.searchParams.set('continue', url);
  const link = document.createElement('a');
  link.href = chooser.href;
  link.target = '_top';
  link.rel = 'noreferrer';
  link.click();
}

export const googleRpc = <T>(operation: string, account: string, payload: unknown = null): Promise<T> =>
  platform === 'Web' && !window.hzGoogle?.cloud && (!window.hzGoogle?.shared || operation.startsWith('covers.'))
    ? webRpc<T>(operation, account, payload)
    : nativeGoogleRpc(operation, account, payload) as Promise<T>;

export function googleTarget(account: GoogleAccount): VaultTarget {
  return {
    list: () => googleRpc<VaultFile[]>('drive.list', account.id),
    write: async changes => {
      for (let start = 0; start < changes.length; start += 30) {
        await googleRpc<void>('drive.write', account.id, changes.slice(start, start + 30));
      }
    },
  };
}

type GoogleCalendarPoint = { date?: string; dateTime?: string };
type GoogleCalendarEntry = {
  id: string; summary?: string; location?: string; status?: string;
  start?: GoogleCalendarPoint; end?: GoogleCalendarPoint;
};
const iso = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map(value => String(value).padStart(2, '0')).join('-');
const time = (date: Date) => [date.getHours(), date.getMinutes()]
  .map(value => String(value).padStart(2, '0')).join(':');

export async function googleCalendar(account: GoogleAccount, start: Date, end: Date): Promise<CalendarEventItem[]> {
  const entries = await googleRpc<GoogleCalendarEntry[]>('calendar.list', account.id, {
    start: start.toISOString(), end: end.toISOString(),
  });
  return entries.flatMap(entry => {
    if (entry.status === 'cancelled' || !entry.start || !entry.end) return [];
    const allDay = Boolean(entry.start.date);
    const a = allDay ? new Date(entry.start.date! + 'T00:00:00') : new Date(entry.start.dateTime!);
    const b = allDay ? new Date(entry.end.date! + 'T00:00:00') : new Date(entry.end.dateTime!);
    if (!Number.isFinite(a.valueOf()) || !Number.isFinite(b.valueOf())) return [];
    const parts: CalendarEventItem[] = [];
    for (let day = new Date(a.getFullYear(), a.getMonth(), a.getDate()); day <= b && day < end; day.setDate(day.getDate() + 1)) {
      const date = iso(day);
      if (allDay && date === iso(b)) continue;
      if (!allDay && date === iso(b) && date !== iso(a) && time(b) === '00:00') continue;
      parts.push({
        id: `google-${entry.id}-${date}`, title: entry.summary || 'موعد Google Calendar',
        date, allDay,
        startTime: allDay ? undefined : date === iso(a) ? time(a) : '00:00',
        endTime: allDay ? undefined : date === iso(b) ? time(b) : '24:00',
        source: 'google_calendar', color: '#6366F1', calendarName: 'Google Calendar',
        location: entry.location, readOnly: true,
      });
    }
    return parts;
  });
}

export interface DrivePdfRef { id: string; resourceKey?: string }

export function drivePdfReference(value: string): DrivePdfRef | undefined {
  const source = value.trim();
  const valid = (part: string) => /^[a-zA-Z0-9_-]{12,150}$/.test(part);
  if (valid(source)) return { id: source };
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return;
    const id = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/|$)/)?.[1] ?? url.searchParams.get('id');
    const resourceKey = [...url.searchParams].find(([key]) => key.toLowerCase() === 'resourcekey')?.[1];
    if (id && valid(id) && (!resourceKey || /^[a-zA-Z0-9_-]{1,200}$/.test(resourceKey))) return { id, resourceKey };
  } catch { return; }
}

export async function pdfAccess(account: GoogleAccount, file: DrivePdfRef) {
  try {
    return await googleRpc<{ size: number }>('drive.pdf', account.id, file);
  } catch (error) {
    if (error instanceof Error && /\b(?:403|404)\b/.test(error.message)) {
      throw Object.assign(new Error('اختَر نفس الملف من Google Drive لمنح التطبيق إذن قراءته بالحساب المرتبط.'), { needsFileGrant: true });
    }
    throw error;
  }
}

export function uploadJournalPhoto(account: GoogleAccount, fileName: string, encoded: string) {
  const image = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z\d+/]+=*)$/u.exec(encoded);
  if (!image || image[2].length > 2_800_000) throw new Error('حجم معاينة الصورة كبير. اختر صورة أصغر.');
  return googleRpc<string>('drive.photo.upload', account.id, { name: fileName, mime: image[1], data: image[2] });
}

export async function readJournalPhoto(account: GoogleAccount, id: string, signal: AbortSignal) {
  if (platform !== 'Web' || window.hzGoogle?.cloud || window.hzGoogle?.shared) return nativeGoogleRpc('drive.photo.read', account.id, id, signal) as Promise<Blob>;
  const image = await googleRpc<{ mime: string; data: string }>('drive.photo.read', account.id, id);
  signal.throwIfAborted();
  return new Blob([decodeBase64(image.data)], { type: image.mime });
}

export interface PhotosSession {
  id: string;
  pickerUri: string;
  expireTime: string;
  pollingConfig?: { pollInterval: string; timeoutIn: string };
  mediaItemsSet?: boolean;
}

export async function startPhotosPicker(account: GoogleAccount) {
  const session = await googleRpc<PhotosSession>('photos.begin', account.id);
  const picker = new URL(session.pickerUri);
  if (picker.origin !== 'https://photos.google.com' || !picker.pathname.startsWith('/picker/')) {
    void googleRpc('photos.end', account.id, session.id).catch(() => {});
    throw new Error('رابط منتقي Google Photos غير صالح');
  }
  return session;
}

export async function collectPhotosSelection(account: GoogleAccount, session: PhotosSession, signal: AbortSignal) {
  const interval = Math.max(1000, (parseFloat(session.pollingConfig?.pollInterval ?? '') || 3) * 1000);
  const lifetime = parseFloat(session.pollingConfig?.timeoutIn ?? '300');
  const deadline = Math.min(Date.parse(session.expireTime) || Infinity, Date.now() + (Number.isFinite(lifetime) ? lifetime : 300) * 1000);
  try {
    while (Date.now() < deadline) {
      await new Promise<void>((resolve, reject) => {
        const abort = () => { clearTimeout(timer); reject(signal.reason); };
        const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, interval);
        if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
      });
      const status = await googleRpc<PhotosSession>('photos.status', account.id, session.id);
      signal.throwIfAborted();
      if (status.mediaItemsSet) return await googleRpc<{ driveFileId: string; label: string }>('photos.import', account.id, session.id);
    }
    throw new Error('انتهت مدة اختيار الصورة. افتح المنتقي مرة أخرى.');
  } finally {
    void googleRpc('photos.end', account.id, session.id).catch(() => {});
  }
}

export async function pdfRange(account: GoogleAccount, file: DrivePdfRef, begin: number, end: number, signal?: AbortSignal) {
  if (platform !== 'Web' || window.hzGoogle?.cloud || window.hzGoogle?.shared) return nativeGoogleRpc('drive.range', account.id, { ...file, begin, end }, signal) as Promise<Uint8Array>;
  const width = 262144;
  const bytes = new Uint8Array(end - begin);
  for (let offset = begin; offset < end; offset += width) {
    signal?.throwIfAborted();
    const limit = Math.min(end, offset + width);
    const encoded = await webRpc<string>('drive.range', account.id, { ...file, begin: offset, end: limit });
    signal?.throwIfAborted();
    const received = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    if (received.byteLength !== limit - offset) throw new Error('الجزء المستلم من PDF غير مكتمل');
    bytes.set(received, offset - begin);
  }
  return bytes;
}

let pickerLoading: Promise<void> | undefined;
export async function pickDrivePdf(account: GoogleAccount): Promise<DrivePdfRef | undefined> {
  const grant = await googleRpc<PickerGrant>('drive.picker', account.id);
  if (!pickerLoading) {
    pickerLoading = new Promise<void>((resolve, reject) => {
      const loaded = () => window.gapi!.load('picker', { callback: resolve, onerror: () => reject(new Error('تعذر تحميل Google Picker')) });
      if (window.gapi) loaded();
      else {
        const script = document.createElement('script');
        script.src = 'https://apis.google.com/js/api.js';
        script.onload = loaded;
        script.onerror = () => reject(new Error('تعذر تحميل Google Picker'));
        document.head.append(script);
      }
    }).catch(error => { pickerLoading = undefined; throw error; });
  }
  await pickerLoading;
  const picker = window.google!.picker!;
  return new Promise((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes('application/pdf');
    const builder = new picker.PickerBuilder()
      .addView(view).setOAuthToken(grant.token).setAppId(grant.projectNumber).setDeveloperKey(grant.developerKey);
    builder.setOrigin(window.google?.script?.host?.origin || window.location.origin);
    const dialog = builder.setCallback((result: { action: string; docs?: { id: string; resourceKey?: string }[] }) => {
      if (result.action === picker.Action.LOADED) window.clearTimeout(timer);
      if (result.action === picker.Action.PICKED || result.action === picker.Action.CANCEL) {
        window.clearTimeout(timer);
        dialog.dispose();
        const file = result.docs?.[0];
        resolve(file && { id: file.id, resourceKey: file.resourceKey });
      }
    }).build();
    const timer = window.setTimeout(() => {
      dialog.dispose();
      reject(new Error('تعذّر فتح منتقي Google Drive. تحقق من الاتصال والحساب، ثم أعد المحاولة.'));
    }, 20000);
    dialog.setVisible(true);
  });
}

export interface AuthorizedDeviceRecord {
  id: string;
  name: string;
  platform: 'Web' | 'Apps Script' | 'Linux' | 'Windows' | 'macOS' | 'Android';
  lastSeenMs: number;
  authorized: boolean;
}

export function currentDevicePlatform(): AuthorizedDeviceRecord['platform'] {
  if (isAppsScriptWeb()) return 'Apps Script';
  return platform;
}

export function currentDeviceId(): string {
  const key = 'hz-device-id';
  let id = localStorage.getItem(key);
  if (!id || !/^[A-Za-z0-9._-]{6,100}$/.test(id)) {
    const plat = currentDevicePlatform().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    id = `${plat}-${crypto.randomUUID().slice(0, 12)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function resetCurrentDeviceId(): void {
  localStorage.removeItem('hz-device-id');
}

export async function clearLocalGoogleSession(message = 'تم إنهاء جلسة هذا الجهاز. سجّل الدخول مجددًا.'): Promise<void> {
  resetCurrentDeviceId();
  invalidateAccessToken();
  if (platform !== 'Web') {
    await nativeRequest('google.session.clear').catch(() => {});
    await nativeRequest('system.clear').catch(() => {});
  }
  window.dispatchEvent(new CustomEvent('hz-session-revoked', { detail: { message } }));
}

export function currentDeviceName(): string {
  const nativeLabel = window.hzNative?.deviceLabel?.trim();
  if (nativeLabel) return nativeLabel;
  const plat = currentDevicePlatform();
  if (plat === 'Apps Script') return 'Google Apps Script';
  if (plat === 'Web') {
    const ua = navigator.userAgent || '';
    const browser = ua.includes('Edg/') ? 'Edge'
      : ua.includes('Brave') ? 'Brave'
      : ua.includes('Firefox/') ? 'Firefox'
      : ua.includes('Chrome/') ? 'Chrome'
      : ua.includes('Safari/') ? 'Safari'
      : 'Browser';
    return `Web · ${browser}`;
  }
  if (plat === 'Android') {
    const ua = navigator.userAgent || '';
    const m = /Android[^;]*;\s*([^)]+?)\s*(?:Build\/|\))/i.exec(ua);
    const model = m?.[1]?.trim();
    return model && model.length <= 28 && !/^K$/i.test(model) ? `Android · ${model}` : 'Android · HZ Life OS';
  }
  if (plat === 'macOS') return 'macOS · Desktop';
  if (plat === 'Linux') return 'Linux · Desktop';
  if (plat === 'Windows') return 'Windows · Desktop';
  return plat;
}

export async function heartbeatAuthorizedDevice(account: GoogleAccount): Promise<{ revoked: boolean }> {
  if (isAppsScriptWeb() && !window.hzGoogle?.shared) return { revoked: false };
  const payload = {
    deviceId: currentDeviceId(),
    platform: currentDevicePlatform(),
    name: currentDeviceName(),
  };
  return googleRpc<{ revoked: boolean }>('devices.heartbeat', account.id, payload);
}

export async function listAuthorizedDevices(account: GoogleAccount): Promise<AuthorizedDeviceRecord[]> {
  const res = await googleRpc<{ devices?: AuthorizedDeviceRecord[] }>('devices.list', account.id);
  return Array.isArray(res?.devices) ? res.devices : [];
}

export async function revokeAuthorizedDevice(account: GoogleAccount, deviceId: string): Promise<{ revoked: boolean }> {
  return googleRpc<{ revoked: boolean }>('devices.revoke', account.id, { deviceId });
}
