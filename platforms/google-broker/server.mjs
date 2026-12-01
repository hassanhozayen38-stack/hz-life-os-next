import { createServer } from 'node:http';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Firestore } from '@google-cloud/firestore';

const {
  GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PUBLIC_ORIGIN, TICKET_ENCRYPTION_KEY,
  GOOGLE_PROJECT_NUMBER, GOOGLE_PICKER_KEY, UNSPLASH_ACCESS_KEY, ALLOWED_ORIGINS = '',
} = process.env;
const encryptionKey = Buffer.from(TICKET_ENCRYPTION_KEY ?? '', 'base64');
if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !PUBLIC_ORIGIN?.startsWith('https://') || encryptionKey.length !== 32) {
  throw new Error('Configure the Google broker client, HTTPS origin, and 32-byte ticket encryption key');
}
const origins = new Set(ALLOWED_ORIGINS.split(',').filter(Boolean));
const db = new Firestore();
const tickets = db.collection('hzOAuthTickets');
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
  return { id: email.toLowerCase(), email };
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
    if (request.method === 'GET' && url.pathname === '/oauth/callback') {
      const ticket = url.searchParams.get('state');
      if (!validTicket(ticket)) return page(response, 'تعذر إكمال الربط. عُد إلى التطبيق.');
      const ref = tickets.doc(ticket);
      const data = (await ref.get()).data();
      if (!data || data.expiresAt.toMillis() <= Date.now() || data.status !== 'pending') return page(response, 'انتهت مدة الربط. عُد إلى التطبيق.');
      const code = url.searchParams.get('code');
      if (!code) {
        if (url.searchParams.get('error') === 'access_denied') await ref.update({ status: 'cancelled' });
        return page(response, 'أُلغي الربط. عُد إلى التطبيق.');
      }
      const grant = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: unseal(data.verifier) });
      if (!grant.refresh_token || !scopes.slice(2).every(scope => grant.scope?.split(' ').includes(scope))) {
        await ref.update({ status: 'cancelled' });
        return page(response, 'اسمح بتفويض Drive وCalendar وGoogle Photos في HZ Life OS ثم حاول ثانية.');
      }
      const account = await googleIdentity(grant.access_token);
      await ref.update({ status: 'authorized', result: seal({
        session: { account, refreshToken: grant.refresh_token }, accessToken: grant.access_token, expiresIn: grant.expires_in,
      }) });
      return page(response, 'تم تفويض حساب Google. يمكنك العودة إلى HZ Life OS.');
    }

    if (request.method !== 'POST' || (origin && !origins.has(origin))) return send(response, 404, { error: 'المسار غير متاح' });
    const body = await jsonBody(request);
    if (url.pathname === '/oauth/start') {
      const ticket = random();
      const secret = random();
      const verifier = random();
      await tickets.doc(ticket).create({ secret: sign(secret), verifier: seal(verifier), status: 'pending', expiresAt: new Date(Date.now() + 6 * 60_000) });
      const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authorizationUrl.search = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID, redirect_uri: redirectUri, response_type: 'code', scope: scopes.join(' '),
        access_type: 'offline', prompt: 'select_account consent', state: ticket,
        code_challenge: digest(verifier).toString('base64url'), code_challenge_method: 'S256',
      });
      return send(response, 200, { ticket, secret, authorizationUrl: authorizationUrl.href });
    }
    if (url.pathname === '/oauth/poll') {
      if (!validTicket(body.ticket)) return send(response, 400, { error: 'طلب تفويض غير صالح' });
      const data = (await tickets.doc(body.ticket).get()).data();
      if (!data || !secretMatches(body.secret, data.secret) || data.expiresAt.toMillis() <= Date.now()) {
        return send(response, 401, { error: 'طلب التفويض منتهي' });
      }
      return send(response, 200, { status: data.status, ...(data.result ? unseal(data.result) : {}) });
    }
    if (url.pathname === '/oauth/refresh') {
      if (typeof body.refreshToken !== 'string' || body.refreshToken.length > 4096) return send(response, 400, { error: 'جلسة غير صالحة' });
      const data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: body.refreshToken });
      return send(response, 200, { accessToken: data.access_token, expiresIn: data.expires_in });
    }
    if (url.pathname === '/picker') {
      return send(response, 200, { projectNumber: GOOGLE_PROJECT_NUMBER, developerKey: GOOGLE_PICKER_KEY });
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
