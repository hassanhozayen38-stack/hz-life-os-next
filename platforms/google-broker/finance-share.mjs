import { randomBytes, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { parseDocument, stringify } from 'yaml';

const scrypt = promisify(derive);
const money = {
  Wallets: ['wallets', 'name kind institutionId balance currency color iconName includeInTotal openingBalance'],
  Transactions: ['transactions', 'type amount currency category subCategory walletId toWalletId date time priority recurrence counterparty receiptName splitNote createdAt linkedTransferId'],
  Budgets: ['budgets', 'category limit spent color'],
  Savings: ['savingsGoals', 'title target current dueDate color'],
  Debts: ['debts', 'direction person title totalAmount paidAmount nextDueDate installmentAmount walletId paidCount'],
};
const days = 30 * 86400;
const viewerAge = 8 * 3600;
const passwordSettings = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const tokenPattern = /^[a-zA-Z0-9_-]{43}$/;
const recordId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/;

export function financePath(path) {
  if (path === 'Settings/finance.md') return true;
  const match = /^([A-Za-z]+)\/([A-Za-z0-9][A-Za-z0-9_.-]{0,119})\.md$/.exec(path);
  return Boolean(match && Object.hasOwn(money, match[1]));
}

export function shareableFinanceFile(path, source) {
  if (!financePath(path) || typeof source !== 'string' || source.length > 131072) return;
  const normalized = source.replace(/^\uFEFF/u, '').replace(/\r\n/g, '\n');
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(normalized);
  if (!header) return;
  try {
    const doc = parseDocument(header[1], { strict: true, uniqueKeys: true });
    if (doc.errors.length) return;
    const fields = doc.toJS({ maxAliasCount: 0 });
    if (!fields || fields.hz_schema !== 1 || !recordId.test(fields.hz_id ?? '') || fields.deletedAt) return;
    let data = {};
    let note = '';
    if (path === 'Settings/finance.md') {
      if (fields.hz_type !== 'preferences' || fields.hz_id !== 'finance') return;
      data.value = Object.fromEntries(Object.entries(fields.value ?? {}).filter(([key, value]) =>
        !['__proto__', 'prototype', 'constructor'].includes(key) && ['essential', 'normal', 'leisure'].includes(value)));
    } else {
      const [kind, allowed] = money[path.split('/')[0]];
      if (fields.hz_type !== kind) return;
      data = Object.fromEntries(allowed.split(' ').flatMap(key => {
        const value = fields[key];
        if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return [[key, value]];
        return [];
      }));
      if (kind === 'transactions') note = normalized.slice(header[0].length).replace(/^\n/u, '');
    }
    return { path, text: '---\n' + stringify({ hz_schema: 1, hz_id: fields.hz_id, hz_type: fields.hz_type, ...data }, { lineWidth: 0 }) + '---\n\n' + note };
  } catch { return; }
}

export async function financePassword(password, salt = randomBytes(16).toString('hex')) {
  if (typeof password !== 'string' || [...password].length < 12 || Buffer.byteLength(password) > 256) {
    throw problem(400, 'استخدم كلمة سر خاصة بالرابط من ١٢ حرفًا على الأقل.');
  }
  const hash = await scrypt(password, Buffer.from(salt, 'hex'), 32, passwordSettings);
  return { salt, hash: hash.toString('hex') };
}

function problem(code, message) { return Object.assign(new Error(message), { statusCode: code }); }
const unknownShare = () => problem(404, 'الرابط غير متاح أو انتهت صلاحيته.');
const gate = (request, origin) => {
  if (request.headers.origin !== origin) throw problem(403, 'المصدر غير مسموح.');
};
const viewCookie = (id, value, age) => `__Secure-hz-finance=${value}; Max-Age=${age}; Path=/share/${id}; Secure; HttpOnly; SameSite=Strict`;
const viewerCookie = request => (request.headers.cookie ?? '').split(';').map(p => p.trim())
  .find(p => p.startsWith('__Secure-hz-finance='))?.slice('__Secure-hz-finance='.length);

export function createFinanceSharing({ db, origin, root, sign, seal, unseal, owner, readFiles, readFile, send }) {
  const links = db.collection('hzFinanceShares');
  const owners = db.collection('hzFinanceOwners');

  const active = (id, doc) => doc && doc.expires > Date.now() && doc.id === id;
  const metadata = id => links.doc(id);
  const view = doc => ({ url: origin + '/share/' + doc.id, expires: doc.expires });

  return async function route(request, response, url, jsonBody) {
    const path = url.pathname;
    if (path === '/web/finance-share') {
      if (request.method !== 'POST') return send(response, 405, { error: 'الطريقة غير متاحة' });
      gate(request, origin);
      const account = await owner(request);
      if (!account) throw problem(401, 'سجّل الدخول في Cloud Run لإدارة المشاركة.');
      const body = await jsonBody(request);
      const pointer = owners.doc(sign(account.id));
      if (body.action === 'status') {
        const { id } = (await pointer.get()).data() ?? {};
        const doc = id && (await metadata(id).get()).data();
        return send(response, 200, { share: active(id, doc) ? view(doc) : null });
      }
      if (body.action !== 'create' && body.action !== 'revoke') throw problem(400, 'الإجراء غير معروف.');
      const next = body.action === 'create' ? {
        id: randomBytes(32).toString('base64url'), owner: account.id, session: account.session,
        expires: Math.min(Date.now() + days * 1000, account.expires), ...(await financePassword(body.password)),
        attempts: 0, windowUntil: 0,
      } : null;
      await db.runTransaction(async tx => {
        const previous = (await tx.get(pointer)).data()?.id;
        if (previous) tx.delete(metadata(previous));
        if (next) { tx.create(metadata(next.id), next); tx.set(pointer, { id: next.id }); }
        else tx.delete(pointer);
      });
      return send(response, 200, { share: next ? view(next) : null });
    }

    const match = /^\/share\/([A-Za-z0-9_-]{43})(?:\/(unlock|snapshot))?$/.exec(path);
    if (!match) return false;
    const [, id, operation] = match;
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.setHeader('X-Frame-Options', 'DENY');
    if (!operation && request.method === 'GET') {
      response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'");
      const html = await readFile(root + '/index.html', 'utf8');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(html.replace('<head>', '<head><base href="/">'));
    }

    if (operation === 'unlock' && request.method === 'POST') {
      gate(request, origin);
      const { password } = await jsonBody(request);
      const doc = await db.runTransaction(async tx => {
        const stored = (await tx.get(metadata(id))).data();
        if (!active(id, stored)) throw unknownShare();
        const now = Date.now();
        const attempts = stored.windowUntil > now ? stored.attempts : 0;
        if (attempts >= 8) throw problem(429, 'محاولات كتير. جرّب بعد ١٥ دقيقة.');
        tx.update(metadata(id), { attempts: attempts + 1, windowUntil: attempts ? stored.windowUntil : now + 900_000 });
        return stored;
      });
      const { hash } = await financePassword(password, doc.salt).catch(() => ({ hash: '0'.repeat(64) }));
      if (!timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(doc.hash, 'hex'))) throw problem(401, 'كلمة سر المشاركة غير صحيحة.');
      const age = Math.min(viewerAge, Math.floor((doc.expires - Date.now()) / 1000));
      response.setHeader('Set-Cookie', viewCookie(id, encodeURIComponent(seal({ id, purpose: 'finance-view', until: Date.now() + age * 1000 })), age));
      return send(response, 200, { unlocked: true });
    }

    if (operation === 'snapshot' && request.method === 'GET') {
      let ticket;
      try { ticket = unseal(decodeURIComponent(viewerCookie(request) ?? '')); } catch { /* Invalid access cookie. */ }
      if (!tokenPattern.test(id) || ticket?.id !== id || ticket.purpose !== 'finance-view' || !(ticket.until > Date.now())) {
        throw problem(401, 'أدخل كلمة سر المشاركة.');
      }
      const doc = (await metadata(id).get()).data();
      if (!active(id, doc)) throw unknownShare();
      return send(response, 200, { files: await readFiles(doc.owner, doc.session) });
    }
    return send(response, 405, { error: 'الطريقة غير متاحة' });
  };
}
