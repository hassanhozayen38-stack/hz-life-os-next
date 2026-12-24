import { createServer } from 'node:http';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createFinanceSharing, sharedDirectories, workspacePath, shareableWorkspaceFile } from './finance-share.mjs';
import { Firestore } from '@google-cloud/firestore';
import { GoogleAuth } from 'google-auth-library';
import { createNativeUpdates } from './native-updates.mjs';
import { birthdayScope, createBirthdayCalendar } from './birthdays.mjs';
import { contactsScope, createGoogleContacts } from './contacts.mjs';
import { createDeviceRegistry } from './devices.mjs';
import { isAllowedGoogleEmail, isValidGasRedirectUri, parseAllowedEmails, privacyPolicyHtml, termsOfServiceHtml } from './legal.mjs';
import { stringify } from 'yaml';

const {
  GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_ORIGIN, TICKET_ENCRYPTION_KEY,
  GOOGLE_PROJECT_NUMBER, GOOGLE_PICKER_KEY, UNSPLASH_ACCESS_KEY, ALLOWED_ORIGINS = '', ALLOWED_GOOGLE_EMAILS = '',
  WEB_ROOT, CONTACT_EMAIL = 'hassanhozayen38@gmail.com', GOOGLE_SITE_VERIFICATION = '',
} = process.env;
const encryptionKey = Buffer.from(TICKET_ENCRYPTION_KEY ?? '', 'base64');
if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !PUBLIC_ORIGIN?.startsWith('https://') || encryptionKey.length !== 32) {
  throw new Error('Configure the Google broker client, HTTPS origin, and 32-byte ticket encryption key');
}
const origins = new Set(ALLOWED_ORIGINS.split(',').filter(Boolean));
const allowedEmails = parseAllowedEmails(ALLOWED_GOOGLE_EMAILS);
if (!allowedEmails.size) throw new Error('Configure at least one permitted Google account (or * for any verified Google account)');
const siteVerificationMeta = /^[A-Za-z0-9._-]{10,128}$/.test(GOOGLE_SITE_VERIFICATION.trim())
  ? `<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION.trim()}">` : '';
const db = new Firestore();
const nativeUpdates = createNativeUpdates({
  bucket: process.env.NATIVE_UPDATES_BUCKET,
  auth: new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }),
});
const syncBirthday = createBirthdayCalendar({ db });
const googleContacts = createGoogleContacts();
const tickets = db.collection('hzOAuthTickets');
const sessions = db.collection('hzWebSessions');
const workspaces = db.collection('hzDriveWorkspaces');
const deviceRegistry = createDeviceRegistry({ db, sessions });
const root = WEB_ROOT ? resolve(WEB_ROOT) : undefined;
const redirectUri = PUBLIC_ORIGIN + '/oauth/callback';
const random = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest();
const sign = secret => digest(secret).toString('hex');
const secretMatches = (value, expected) => typeof value === 'string' && timingSafeEqual(digest(value), Buffer.from(expected, 'hex'));
const validTicket = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const scopes = [
  'openid', 'email', 'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
];

function seal(data) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
function unseal(sealed) {
  const bytes = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]));
}

async function tokenRequest(fields) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, ...fields }),
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error === 'invalid_grant' ? 'جدّد ربط حساب Google من الإعدادات.' : 'تعذر تفويض Google');
    error.statusCode = data.error === 'invalid_grant' ? 401 : 502;
    throw error;
  }
  return data;
}

async function googleIdentity(accessToken) {
  const profile = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken },
  });
  if (!profile.ok) throw Object.assign(new Error('تعذر تحديد حساب Google'), { statusCode: 401 });
  const { email, email_verified: verified } = await profile.json();
  if (!verified || typeof email !== 'string') throw new Error('يلزم حساب Google بعنوان بريد مؤكد');
  const id = email.toLowerCase();
  if (!isAllowedGoogleEmail(id, allowedEmails)) throw Object.assign(new Error('الحساب خارج قائمة الوصول الخاصة.'), { statusCode: 403 });
  return { id, email };
}

const sessionAge = 30 * 86400;
const cookie = (name, value, age) => `__Host-${name}=${value}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`;
const cookieValue = (request, name) => (request.headers.cookie ?? '').split(';')
  .map(part => part.trim()).find(part => part.startsWith('__Host-' + name + '='))?.split('=')[1];
const redirect = (response, location) => response.writeHead(303, { Location: location }).end();

async function storedWebSession(key) {
  const doc = await sessions.doc(key).get();
  const session = doc.data();
  if (!session || session.expiresAt.toMillis() <= Date.now()) return;
  const result = unseal(session.value);
  return isAllowedGoogleEmail(result.account.id, allowedEmails) ? { ...result, session: key, expires: session.expiresAt.toMillis() } : undefined;
}

async function webSession(request) {
  const id = cookieValue(request, 'hz-session');
  if (!validTicket(id)) return;
  return storedWebSession(sign(id));
}

async function currentWebToken(session) {
  if (session.until > Date.now() + 90_000) return session;
  const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refreshToken });
  const account = await googleIdentity(data.access_token);
  if (account.id !== session.account.id) throw Object.assign(new Error('الحساب مختلف'), { statusCode: 403 });
  const current = { account: session.account, refreshToken: session.refreshToken, accessToken: data.access_token, until: Date.now() + data.expires_in * 1000 };
  await sessions.doc(session.session).update({ value: seal(current) });
  return current;
}

const sharedCache = new Map();
async function sharedFiles(account, sessionKey, apps) {
  const session = await storedWebSession(sessionKey);
  if (!session || session.account.id !== account) throw Object.assign(new Error('انتهت صلاحية رابط المشاهدة.'), { statusCode: 410 });
  const key = sign(JSON.stringify([account, sessionKey, apps]));
  const existing = sharedCache.get(key);
  if (existing && existing.freshUntil > Date.now()) return existing.files;
  const media = existing?.media ?? new Map();
  const files = fetchSharedRecords(account, session, apps, media).catch(error => {
    if (sharedCache.get(key)?.files === files) sharedCache.delete(key);
    throw error;
  });
  if (sharedCache.size >= 16 && !sharedCache.has(key)) sharedCache.delete(sharedCache.keys().next().value);
  sharedCache.set(key, { files, media, freshUntil: Date.now() + 35_000 });
  return files;
}

async function fetchSharedRecords(account, session, apps, media) {
  const { folderId } = (await workspaces.doc(sign(account)).get()).data() ?? {};
  const hasDriveFolder = /^[A-Za-z0-9_-]{12,150}$/.test(folderId ?? '');
  if (!hasDriveFolder && !apps.includes('calendar')) return [];
  const { accessToken } = await currentWebToken(session);
  const calendar = apps.includes('calendar') ? sharedCalendar(accessToken).catch(() => []) : [];
  if (!hasDriveFolder) return calendar;
  const get = async (suffix, parameters) => {
    const response = await fetch('https://www.googleapis.com/drive/v3/files' + suffix + '?' + new URLSearchParams(parameters), {
      headers: { Authorization: 'Bearer ' + accessToken }, signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw Object.assign(new Error('تعذّر قراءة البيانات المتزامنة من Google Drive.'), { statusCode: 502 });
    return response;
  };
  const records = [];
  let pageToken;
  const directories = sharedDirectories(apps);
  do {
    const response = await get('', {
      q: `'${folderId}' in parents and trashed = false and (${directories.map(name => `appProperties has { key='hzDirectory' and value='${name}' }`).join(' or ')})`,
      fields: 'files(id,name,size,version,appProperties),nextPageToken', pageSize: '1000', ...(pageToken ? { pageToken } : {}),
    });
    const page = await response.json();
    for (const item of page.files ?? []) {
      const path = item.appProperties?.hzDirectory + '/' + item.name;
      if (workspacePath(path, apps) && Number(item.size) <= 131072) records.push({ ...item, path });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);

  const stillPresent = new Set(records.map(item => item.id));
  for (const id of media.keys()) if (!stillPresent.has(id)) media.delete(id);
  const result = [];
  for (let start = 0; start < records.length; start += 12) {
    const batch = await Promise.all(records.slice(start, start + 12).map(async item => {
      const existing = media.get(item.id);
      if (existing?.version === item.version && existing?.path === item.path) return existing.file;
      const data = await get('/' + encodeURIComponent(item.id), { alt: 'media' });
      const file = shareableWorkspaceFile(item.path, await data.text(), apps);
      media.set(item.id, { version: item.version, path: item.path, file });
      return file;
    }));
    result.push(...batch.filter(Boolean));
  }
  return [...result, ...await calendar];
}

async function sharedCalendar(accessToken) {
  const now = new Date();
  const timeMin = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1)).toISOString();
  const timeMax = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 13, 1)).toISOString();
  const files = new Map();
  let pageToken;
  do {
    const query = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', maxResults: '250',
      fields: 'nextPageToken,items(id,summary,start,end,location,status)', ...(pageToken ? { pageToken } : {}) });
    const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + query, {
      headers: { Authorization: 'Bearer ' + accessToken }, signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('تعذّر قراءة تقويم Google');
    const page = await response.json();
    for (const entry of page.items ?? []) {
      const start = entry.start?.dateTime ?? entry.start?.date;
      const end = entry.end?.dateTime ?? entry.end?.date;
      if (entry.status === 'cancelled' || typeof entry.id !== 'string' || typeof start !== 'string' || typeof end !== 'string') continue;
      const id = 'shared-google-' + sign(entry.id);
      const allDay = Boolean(entry.start.date);
      const fields = {
        hz_schema: 1, hz_id: id, hz_type: 'calendarEvents', title: entry.summary || 'موعد Google Calendar',
        source: 'google_calendar', date: start.slice(0, 10), location: entry.location, calendarName: 'Google Calendar', allDay,
        startTime: allDay ? undefined : start.slice(11, 16), endTime: allDay ? undefined : end.slice(11, 16), endDate: end.slice(0, 10),
      };
      files.set(id, { path: `Calendar/${id}.md`, text: '---\n' + stringify(fields, { lineWidth: 0 }) + '---\n\n' });
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return [...files.values()];
}

async function startLogin(mode, targetRedirectUri = redirectUri) {
  const ticket = random();
  const secret = random();
  const verifier = random();
  await tickets.doc(ticket).create({
    mode,
    secret: sign(secret),
    verifier: seal(verifier),
    redirectUri: targetRedirectUri,
    status: 'pending',
    expiresAt: new Date(Date.now() + 6 * 60_000),
  });
  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorizationUrl.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: targetRedirectUri, response_type: 'code', scope: [...scopes, birthdayScope, contactsScope].join(' '),
    access_type: 'offline', prompt: 'select_account consent', state: ticket,
    code_challenge: digest(verifier).toString('base64url'), code_challenge_method: 'S256',
  });
  return { ticket, secret, authorizationUrl: authorizationUrl.href };
}

async function completeOAuthTicket(ref, data, code, error, targetRedirectUri) {
  if (!code) {
    if (error === 'access_denied') await ref.update({ status: 'cancelled' });
    return { status: 'cancelled', message: 'أُلغي الربط. عُد إلى التطبيق.' };
  }
  const grant = await tokenRequest({
    grant_type: 'authorization_code',
    code,
    redirect_uri: targetRedirectUri,
    code_verifier: unseal(data.verifier),
  });
  if (!grant.refresh_token || !scopes.slice(2).every(scope => grant.scope?.split(' ').includes(scope))) {
    await ref.update({ status: 'cancelled' });
    return { status: 'cancelled', message: 'اسمح بتفويض Drive وCalendar وGoogle Photos في HZ Life OS ثم حاول ثانية.' };
  }
  const account = await googleIdentity(grant.access_token);
  if (data.mode === 'web') {
    const id = random();
    await sessions.doc(sign(id)).create({
      expiresAt: new Date(Date.now() + sessionAge * 1000),
      value: seal({
        account,
        refreshToken: grant.refresh_token,
        accessToken: grant.access_token,
        until: Date.now() + grant.expires_in * 1000,
      }),
    });
    await ref.update({ status: 'authorized' });
    return { status: 'authorized', webSessionId: id };
  }
  await ref.update({
    status: 'authorized',
    result: seal({
      session: { account, refreshToken: grant.refresh_token },
      accessToken: grant.access_token,
      expiresIn: grant.expires_in,
    }),
  });
  return { status: 'authorized', message: 'تم تفويض حساب Google. يمكنك العودة إلى HZ Life OS.' };
}

const staticTypes = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const pwaHead = '<link rel="icon" type="image/png" href="/assets/hz-icon-192.png">' +
  '<link rel="apple-touch-icon" href="/assets/hz-icon-192.png"><link rel="manifest" href="/manifest.webmanifest">' +
  '<meta name="theme-color" content="#0f172a"><script src="/assets/hz-install.js"></script>';

async function serveWeb(request, response, url) {
  if (url.pathname === '/privacy' || url.pathname === '/privacy/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    });
    return response.end(privacyPolicyHtml({ origin: PUBLIC_ORIGIN, contactEmail: CONTACT_EMAIL }));
  }
  if (url.pathname === '/terms' || url.pathname === '/terms/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    });
    return response.end(termsOfServiceHtml({ origin: PUBLIC_ORIGIN, contactEmail: CONTACT_EMAIL }));
  }
  if (url.pathname === '/web/start') {
    const login = await startLogin('web');
    response.setHeader('Set-Cookie', cookie('hz-login', login.secret, 360));
    return redirect(response, login.authorizationUrl);
  }
  const session = await webSession(request);
  if (url.pathname === '/') {
    response.setHeader('X-Frame-Options', 'DENY');
    if (!session) {
      const welcome = await readFile(resolve(root, 'welcome.html'), 'utf8');
      const appearance = /^(dark|light)\.([a-z]{1,10})$/.exec(cookieValue(request, 'hz-appearance') ?? '');
      const html = appearance
        ? welcome.replace('<main class="hz-welcome" dir="rtl"', `<main class="hz-welcome" dir="rtl" data-theme="${appearance[1]}" data-welcome-accent="${appearance[2]}"`)
        : welcome;
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; manifest-src 'self'; font-src data:; base-uri 'none'; frame-ancestors 'none'" });
      return response.end(html.replace('<head>', '<head>' + siteVerificationMeta + pwaHead));
    }
    const bootstrap = JSON.stringify({ deploymentUrl: PUBLIC_ORIGIN, cloud: true, account: session.account, photosPicker: true }).replace(/</g, '\\u003c');
    const html = await readFile(resolve(root, 'index.html'), 'utf8');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return response.end(html.replace('<head>', '<head>' + pwaHead).replace('</head>', () => '<script>window.hzGoogle=' + bootstrap + ';</script></head>'));
  }
  if (url.pathname === '/manifest.webmanifest') {
    const manifest = await readFile(resolve(root, 'manifest.webmanifest'));
    response.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
    return response.end(manifest);
  }
  if (url.pathname === '/hz-notifications.js') {
    const worker = await readFile(resolve(root, 'hz-notifications.js'));
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
    return response.end(worker);
  }
  const path = resolve(root, '.' + decodeURIComponent(url.pathname));
  const type = staticTypes[extname(path)];
  if (!path.startsWith(root + sep) || !/^\/(assets|licenses)\//.test(url.pathname) || !type) return send(response, 404, { error: 'المسار غير متاح' });
  const data = await readFile(path).catch(error => { if (error.code !== 'ENOENT') throw error; });
  if (!data) return send(response, 404, { error: 'الملف غير موجود' });
  response.writeHead(200, { 'Content-Type': type });
  response.end(data);
}

async function jsonBody(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 16384) throw Object.assign(new Error('الطلب كبير جدًا'), { statusCode: 413 });
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const send = (response, status, value) => {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
};

const page = (response, message) => {
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'" });
  response.end('<!doctype html><html lang="ar" dir="rtl"><title>HZ Life OS</title><p>' + message + '</p></html>');
};

const financeRoute = root && createFinanceSharing({
  db, origin: PUBLIC_ORIGIN, root, sign, seal, unseal, readFile, readFiles: sharedFiles, send,
  owner: async request => {
    const session = await webSession(request);
    return session && { id: session.account.id, session: session.session, expires: session.expires };
  },
});

createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  const origin = request.headers.origin;
  if (origin && origins.has(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  const url = new URL(request.url, PUBLIC_ORIGIN);
  try {
    if (request.method === 'OPTIONS') return response.writeHead(origin && origins.has(origin) ? 204 : 403).end();
    if (request.method === 'GET' && url.pathname === '/healthz') return send(response, 200, { ready: true });
    if (request.method === 'GET' && url.pathname === '/oauth/callback') {
      const ticket = url.searchParams.get('state');
      if (!validTicket(ticket)) return page(response, 'تعذر إكمال الربط. عُد إلى التطبيق.');
      const ref = tickets.doc(ticket);
      const data = (await ref.get()).data();
      if (!data || data.expiresAt.toMillis() <= Date.now() || data.status !== 'pending') return page(response, 'انتهت مدة الربط. عُد إلى التطبيق.');
      if (data.mode === 'web' && !secretMatches(cookieValue(request, 'hz-login'), data.secret)) return page(response, 'ابدأ الدخول من نفس المتصفح.');
      const outcome = await completeOAuthTicket(
        ref,
        data,
        url.searchParams.get('code'),
        url.searchParams.get('error'),
        redirectUri,
      );
      if (outcome.webSessionId) {
        response.setHeader('Set-Cookie', [cookie('hz-session', outcome.webSessionId, sessionAge), cookie('hz-login', '', 0)]);
        return redirect(response, '/');
      }
      return page(response, outcome.message);
    }

    if (financeRoute && (url.pathname.startsWith('/share/') || url.pathname === '/web/finance-share')) {
      if (await financeRoute(request, response, url, jsonBody) === false) return send(response, 404, { error: 'الرابط غير متاح' });
      return;
    }
    if (root && request.method === 'GET') return await serveWeb(request, response, url);
    if (request.method !== 'POST' || (origin && origin !== PUBLIC_ORIGIN && !origins.has(origin))) return send(response, 404, { error: 'المسار غير متاح' });
    const body = await jsonBody(request);
    if (root && url.pathname === '/web/access') {
      if (origin !== PUBLIC_ORIGIN) return send(response, 403, { error: 'المصدر غير مسموح' });
      const session = await webSession(request);
      if (!session || session.account.id !== body.account) return send(response, 401, { error: 'سجّل الدخول مجددًا' });
      const current = await currentWebToken(session);
      return send(response, 200, { accessToken: current.accessToken, expiresIn: Math.floor((current.until - Date.now()) / 1000) });
    }
    if (url.pathname === '/oauth/start') {
      if (body?.redirectUri !== undefined && !isValidGasRedirectUri(body.redirectUri)) {
        return send(response, 400, { error: 'رابط إعادة التوجيه غير صالح' });
      }
      return send(response, 200, body?.redirectUri ? await startLogin('gas', body.redirectUri) : await startLogin('native'));
    }
    if (url.pathname === '/oauth/gas-callback') {
      if (!validTicket(body?.ticket)) return send(response, 400, { error: 'طلب تفويض غير صالح' });
      const ref = tickets.doc(body.ticket);
      const data = (await ref.get()).data();
      if (!data || data.mode !== 'gas' || !isValidGasRedirectUri(data.redirectUri) || data.expiresAt.toMillis() <= Date.now() || data.status !== 'pending') {
        return send(response, 400, { error: 'انتهت مدة الربط. عُد إلى التطبيق وحاول من جديد.' });
      }
      const outcome = await completeOAuthTicket(
        ref,
        data,
        typeof body.code === 'string' ? body.code : '',
        typeof body.error === 'string' ? body.error : '',
        data.redirectUri,
      );
      return send(response, 200, outcome);
    }
    if (url.pathname === '/oauth/poll') {
      if (!validTicket(body.ticket)) return send(response, 400, { error: 'طلب تفويض غير صالح' });
      const data = (await tickets.doc(body.ticket).get()).data();
      if (!data || (data.mode !== 'native' && data.mode !== 'gas') || !secretMatches(body.secret, data.secret) || data.expiresAt.toMillis() <= Date.now()) {
        return send(response, 401, { error: 'طلب التفويض منتهي' });
      }
      return send(response, 200, { status: data.status, ...(data.result ? unseal(data.result) : {}) });
    }
    if (url.pathname === '/oauth/refresh') {
      if (typeof body.refreshToken !== 'string' || body.refreshToken.length > 4096) return send(response, 400, { error: 'جلسة غير صالحة' });
      const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: body.refreshToken });
      await googleIdentity(data.access_token);
      return send(response, 200, { accessToken: data.access_token, expiresIn: data.expires_in });
    }
    if (url.pathname === '/calendar/birthday') {
      const account = await googleIdentity(body.accessToken);
      return send(response, 200, await syncBirthday(account, body.accessToken, body.contact));
    }
    if (url.pathname === '/contacts/list') {
      await googleIdentity(body.accessToken);
      return send(response, 200, { contacts: await googleContacts.list(body.accessToken) });
    }
    if (url.pathname === '/contacts/upsert') {
      await googleIdentity(body.accessToken);
      return send(response, 200, { contact: await googleContacts.upsert(body.accessToken, body.contact) });
    }
    if (url.pathname === '/devices/heartbeat') {
      const account = await googleIdentity(body.accessToken);
      const currentWeb = await webSession(request);
      const result = await deviceRegistry.heartbeat(account, body, currentWeb?.session);
      if (result.revoked) {
        return send(response, 401, { error: 'تم إنهاء جلسة هذا الجهاز من جهاز آخر. سجّل الدخول مجددًا.', revoked: true });
      }
      return send(response, 200, result);
    }
    if (url.pathname === '/devices/list') {
      const account = await googleIdentity(body.accessToken);
      return send(response, 200, { devices: await deviceRegistry.list(account) });
    }
    if (url.pathname === '/devices/revoke') {
      const account = await googleIdentity(body.accessToken);
      return send(response, 200, await deviceRegistry.revoke(account, body.deviceId));
    }
    if (url.pathname === '/native/updates/check' || url.pathname === '/native/updates/download') {
      await googleIdentity(body.accessToken);
      return send(response, 200, await nativeUpdates(body, url.pathname.endsWith('/download')));
    }
    if (url.pathname === '/picker') {
      await googleIdentity(body.accessToken);
      return send(response, 200, { projectNumber: GOOGLE_PROJECT_NUMBER, developerKey: GOOGLE_PICKER_KEY });
    }
    if (url.pathname === '/vault/folder') {
      const account = await googleIdentity(body.accessToken);
      if (typeof body.candidate !== 'string' || !/^[A-Za-z0-9_-]{12,150}$/.test(body.candidate)) {
        return send(response, 400, { error: 'مرجع مجلد Drive غير صالح' });
      }
      const ref = workspaces.doc(sign(account.id));
      const id = await db.runTransaction(async transaction => {
        const known = (await transaction.get(ref)).data()?.folderId;
        if (known) return known;
        transaction.create(ref, { folderId: body.candidate });
        return body.candidate;
      });
      return send(response, 200, { id });
    }
    if (['/photos/begin', '/photos/status', '/photos/end', '/photos/selection'].includes(url.pathname)) {
      await googleIdentity(body.accessToken);
      const operation = url.pathname.split('/').at(-1);
      if (operation !== 'begin' && (typeof body.sessionId !== 'string' || !body.sessionId || body.sessionId.length > 512 || /[/?#]/.test(body.sessionId))) {
        return send(response, 400, { error: 'مرجع جلسة Google Photos غير صالح' });
      }
      const authorization = { Authorization: 'Bearer ' + body.accessToken };
      const sessionId = encodeURIComponent(body.sessionId ?? '');
      const endpoint = operation === 'begin' ? 'sessions' : operation === 'selection'
        ? 'mediaItems?pageSize=1&sessionId=' + sessionId : 'sessions/' + sessionId;
      const options = operation === 'begin' ? { method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickingConfig: { maxItemCount: '1' } }) } : { headers: authorization, method: operation === 'end' ? 'DELETE' : 'GET' };
      const result = await fetch('https://photospicker.googleapis.com/v1/' + endpoint, { ...options, redirect: 'error' });
      if (!result.ok) return send(response, result.status, { error: 'تعذر الوصول إلى Google Photos (' + result.status + ')' });
      if (operation === 'end') return send(response, 200, {});
      const data = await result.json();
      if (operation !== 'selection') return send(response, 200, data);
      const item = data.mediaItems?.[0];
      const photo = item?.mediaFile;
      if (item?.type !== 'PHOTO' || !/^https:\/\/[a-z\d.-]+\.googleusercontent\.com\//i.test(photo?.baseUrl || '')) {
        return send(response, 400, { error: 'اختر صورة من Google Photos' });
      }
      const image = await fetch(photo.baseUrl + '=w1800-h1800', { headers: authorization, redirect: 'error' });
      const mime = image.headers.get('Content-Type')?.split(';')[0];
      if (!image.ok || !/^image\/(?:webp|jpeg|png)$/.test(mime || '') || Number(image.headers.get('Content-Length')) > 2_100_000) {
        return send(response, 400, { error: 'صيغة أو حجم الصورة غير مدعوم للمعاينة' });
      }
      const bytes = Buffer.from(await image.arrayBuffer());
      if (!bytes.length || bytes.length > 2_100_000) return send(response, 400, { error: 'حجم الصورة غير مدعوم للمعاينة' });
      return send(response, 200, { name: photo.filename || 'Google Photos', mime, data: bytes.toString('base64') });
    }
    if (url.pathname === '/covers/search' || url.pathname === '/covers/select') {
      await googleIdentity(body.accessToken);
      if (!UNSPLASH_ACCESS_KEY) return send(response, 503, { error: 'خدمة Unsplash غير مهيأة' });
      const search = url.pathname.endsWith('search');
      if (!search && !/^[A-Za-z0-9_-]{4,60}$/.test(body.value)) return send(response, 400, { error: 'معرّف الصورة غير صالح' });
      const endpoint = search
        ? 'https://api.unsplash.com/search/photos?' + new URLSearchParams({ query: String(body.value).slice(0, 100), per_page: '12' })
        : 'https://api.unsplash.com/photos/' + body.value + '/download';
      const result = await fetch(endpoint, { headers: { Authorization: 'Client-ID ' + UNSPLASH_ACCESS_KEY, 'Accept-Version': 'v1' } });
      if (!result.ok) return send(response, 502, { error: 'تعذر الاتصال بـ Unsplash' });
      return send(response, 200, await result.json());
    }
    return send(response, 404, { error: 'المسار غير متاح' });
  } catch (error) {
    if (url.pathname === '/oauth/callback') return page(response, 'تعذر إكمال الربط. عُد إلى التطبيق لتجربة الربط مجددًا.');
    return send(response, error.statusCode ?? 500, { error: error.statusCode ? error.message : 'تعذر إكمال الطلب' });
  }
}).listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
