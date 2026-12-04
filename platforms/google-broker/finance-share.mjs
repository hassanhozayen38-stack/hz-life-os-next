import { randomBytes, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { parseDocument, stringify } from 'yaml';

const scrypt = promisify(derive);
const money = {
  Wallets: ['wallets', 'name kind institutionId balance currency color iconName includeInTotal openingBalance'],
  Transactions: ['transactions', 'type amount currency category subCategory walletId toWalletId date time priority recurrence counterparty receiptName splitNote createdAt linkedTransferId debtId debtSpread'],
  Budgets: ['budgets', 'category limit spent color'],
  Savings: ['savingsGoals', 'title target current dueDate color'],
  Debts: ['debts', 'direction person title currency totalAmount paidAmount nextDueDate installmentAmount walletId paidCount reminderTime', '', { paymentPlan: 'dueDate amountCents', planPaymentIds: [] }],
};
const groups = {
  tasks: { Tasks: ['tasks', 'title status priority durationMinutes startDate startTime dueDate endTime recurrence createdAt completedAt', 'description', { tags: [], subtasks: 'title done', attachments: false }] },
  calendar: { Calendar: ['calendarEvents', 'title date allDay startTime endTime source location calendarName color'] },
  habits: { Habits: ['habits', 'title iconName color type target unit schedule reminderTime createdAt', '', { logs: 'dates' }] },
  para: { PARA: ['paraItems', 'title kind previousKind coverMode color iconName status nextAction dueDate updatedAt', 'subtitle', { milestones: 'title done' }] },
  focus: { Focus: ['focusSessions', 'mode durationMinutes completedAt date'] },
  library: {
    Library: ['books', 'title author isbn edition format status coverColor totalPages currentPage furthestPage rereadCount rating lastReadAt', 'personalNotes',
      { categories: [], bookmarks: [], chapters: 'title page content', highlights: 'page chapter quote note createdAt' }],
    'Reading Notes': ['readingNotes', 'bookId page chapter quote createdAt', 'note'],
  },
  knowledge: {
    Knowledge: ['notes', 'title category source pinned favorite updatedAt', 'content', { tags: [], attachments: false, revisions: 'timestamp summary' }],
    Review: ['flashcards', 'deck front dueDate cardType pronunciation example sourceTitle easeFactor intervalDays repetitions', 'back'],
    Inbox: ['inboxCaptures', 'createdAt source', 'text'],
  },
  finances: { ...money, Settings: ['preferences', ''] },
  relationships: { Relationships: ['people', 'name relation color lastContactDate nextFollowUpDate followUpDays birthday phoneOrEmail', '', { logs: 'date note channel', relations: [] }] },
  journal: { Journal: ['journalEntries', 'title date isDraft mood energy reviewType', 'content', { photos: false, gratitude: [] }] },
};
const defaultApps = ['finances'];
const directories = new Map(Object.entries(groups).flatMap(([app, folders]) => Object.entries(folders).map(([folder, schema]) => [folder, { app, schema }])));
export function sharedDirectories(apps) { return apps.flatMap(app => Object.keys(groups[app])); }
function selectedApps(value) {
  if (!Array.isArray(value) || !value.length || value.length > Object.keys(groups).length || value.some(app => typeof app !== 'string' || !Object.hasOwn(groups, app))) {
    throw problem(400, 'اختَر تطبيقًا واحدًا على الأقل من التطبيقات المتاحة.');
  }
  return Object.keys(groups).filter(app => value.includes(app));
}
const days = 30 * 86400;
const viewerAge = 8 * 3600;
const passwordSettings = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const tokenPattern = /^[a-zA-Z0-9_-]{43}$/;
const recordId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/;

function sharedPath(path) {
  const match = /^([A-Za-z ]+)\/([A-Za-z0-9][A-Za-z0-9_.-]{0,119})\.md$/.exec(path);
  if (!match || match[1] === 'Settings' && path !== 'Settings/finance.md') return;
  return directories.get(match[1]);
}

export function workspacePath(path, apps) { return apps.includes(sharedPath(path)?.app); }
export function financePath(path) { return workspacePath(path, defaultApps); }
export function shareableFinanceFile(path, source) { return shareableWorkspaceFile(path, source, defaultApps); }

const scalar = value => typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);
function pickScalars(value, fields) {
  return Object.fromEntries(fields.split(' ').filter(key => key && scalar(value?.[key])).map(key => [key, value[key]]));
}

export function shareableWorkspaceFile(path, source, apps) {
  const target = sharedPath(path);
  if (!target || !apps.includes(target.app) || typeof source !== 'string' || source.length > 131072) return;
  const normalized = source.replace(/^\uFEFF/u, '').replace(/\r\n/g, '\n');
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(normalized);
  if (!header) return;
  try {
    const doc = parseDocument(header[1], { strict: true, uniqueKeys: true });
    if (doc.errors.length) return;
    const fields = doc.toJS({ maxAliasCount: 0 });
    const [kind, allowed, bodyField = '', lists = {}] = target.schema;
    if (!fields || fields.hz_schema !== 1 || fields.hz_type !== kind || typeof fields.hz_id !== 'string' ||
        !recordId.test(fields.hz_id) || ['constructor', 'prototype'].includes(fields.hz_id) || fields.deletedAt) return;
    let data = {};
    let note = '';
    if (path === 'Settings/finance.md') {
      if (fields.hz_type !== 'preferences' || fields.hz_id !== 'finance') return;
      data.value = Object.fromEntries(Object.entries(fields.value ?? {}).filter(([key, value]) =>
        !['__proto__', 'prototype', 'constructor'].includes(key) && ['essential', 'normal', 'leisure'].includes(value)));
    } else {
      data = pickScalars(fields, allowed);
      for (const [key, shape] of Object.entries(lists)) {
        const value = fields[key];
        if (value === undefined && (kind === 'debts' || kind === 'people' && key === 'relations')) continue;
        if (shape === 'dates') {
          data[key] = Object.fromEntries(Object.entries(value ?? {}).filter(([date, entry]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && scalar(entry)));
        } else {
          const list = Array.isArray(value) ? value : [];
          data[key] = !shape ? [] : Array.isArray(shape) ? list.filter(scalar) : list.flatMap(entry =>
            entry && typeof entry === 'object' && !Array.isArray(entry) ? [pickScalars(entry, shape)] : []);
        }
      }
      if (bodyField || kind === 'transactions') note = normalized.slice(header[0].length).replace(/^\n/u, '');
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
  const scope = doc => doc.apps ?? defaultApps;
  const view = doc => ({ url: origin + '/share/' + doc.id, expires: doc.expires, apps: scope(doc) });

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
        return send(response, 200, { share: active(id, doc) && doc.owner === account.id ? view(doc) : null });
      }
      if (body.action === 'update') {
        const apps = selectedApps(body.apps);
        const result = await db.runTransaction(async tx => {
          const { id } = (await tx.get(pointer)).data() ?? {};
          const doc = id && (await tx.get(metadata(id))).data();
          if (!active(id, doc) || doc.owner !== account.id || body.url !== view(doc).url) throw unknownShare();
          tx.update(metadata(id), { apps });
          return view({ ...doc, apps });
        });
        return send(response, 200, { share: result });
      }
      if (body.action !== 'create' && body.action !== 'revoke') throw problem(400, 'الإجراء غير معروف.');
      const next = body.action === 'create' ? {
        id: randomBytes(32).toString('base64url'), owner: account.id, session: account.session,
        expires: Math.min(Date.now() + days * 1000, account.expires), ...(await financePassword(body.password)),
        apps: body.apps === undefined ? defaultApps : selectedApps(body.apps), attempts: 0, windowUntil: 0,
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
      const ref = metadata(id);
      const doc = (await ref.get()).data();
      if (!active(id, doc)) throw unknownShare();
      const files = await readFiles(doc.owner, doc.session, scope(doc));
      const current = (await ref.get()).data();
      if (!active(id, current)) throw unknownShare();
      const apps = scope(current);
      return send(response, 200, { apps, files: files.filter(file => workspacePath(file.path, apps)) });
    }
    return send(response, 405, { error: 'الطريقة غير متاحة' });
  };
}
