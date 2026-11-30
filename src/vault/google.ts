import type { CalendarEventItem } from '../types/lifeos';
import type { VaultFile } from './markdown';
import { platform } from './platform';
import { connectNativeGoogle, nativeGoogleAccount, nativeGoogleConfigured, nativeGoogleRpc } from './nativeGoogle';
import type { VaultTarget } from './vault';

export interface GoogleAccount {
  id: string;
  email: string;
}
interface WebConfig {
  deploymentUrl: string;
  account?: GoogleAccount;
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

export function webRpc<T>(operation: string, account: string, payload: unknown = null): Promise<T> {
  const runner = window.google?.script?.run;
  if (!runner) return Promise.reject(new Error('افتح رابط النشر على Google Apps Script لربط الحساب'));
  return new Promise((resolve, reject) => {
    runner
      .withSuccessHandler(value => resolve(value as T))
      .withFailureHandler(error => reject(new Error(error.message)))
      .hzRpc(operation, account, payload);
  });
}

export async function readNativeAccount() {
  if (platform === 'Web') return undefined;
  return nativeGoogleAccount();
}

export async function connectGoogle(): Promise<GoogleAccount | undefined> {
  if (platform !== 'Web') return connectNativeGoogle();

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
  platform === 'Web'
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

export const drivePdfId = (value: string): string | undefined => {
  const source = value.trim();
  if (/^[a-zA-Z0-9_-]{12,150}$/.test(source)) return source;
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return;
    const id = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? url.searchParams.get('id');
    return id && /^[a-zA-Z0-9_-]{12,150}$/.test(id) ? id : undefined;
  } catch { return; }
};

export function pdfAccess(account: GoogleAccount, fileId: string) {
  return googleRpc<{ token?: string; size: number }>('drive.pdf', account.id, fileId);
}

export async function pdfRange(account: GoogleAccount, id: string, begin: number, end: number) {
  const width = 262144;
  const bytes = new Uint8Array(end - begin);
  for (let offset = begin; offset < end; offset += width) {
    const limit = Math.min(end, offset + width);
    const encoded = await webRpc<string>('drive.range', account.id, { id, begin: offset, end: limit });
    const received = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    if (received.byteLength !== limit - offset) throw new Error('الجزء المستلم من PDF غير مكتمل');
    bytes.set(received, offset - begin);
  }
  return bytes;
}

let pickerLoading: Promise<void> | undefined;
export async function pickDrivePdf(account: GoogleAccount): Promise<string | undefined> {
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
  return new Promise(resolve => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes('application/pdf');
    const builder = new picker.PickerBuilder()
      .addView(view).setOAuthToken(grant.token).setAppId(grant.projectNumber).setDeveloperKey(grant.developerKey);
    const origin = window.google?.script?.host?.origin;
    if (origin) builder.setOrigin(origin);
    builder.setCallback((result: { action: string; docs?: { id: string }[] }) => {
      if (result.action === picker.Action.PICKED) resolve(result.docs?.[0]?.id);
      if (result.action === picker.Action.CANCEL) resolve(undefined);
    }).build().setVisible(true);
  });
}
