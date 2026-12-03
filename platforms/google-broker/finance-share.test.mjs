import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createFinanceSharing, financePath, shareableFinanceFile, shareableWorkspaceFile, sharedDirectories } from './finance-share.mjs';

const origin = 'https://hz.example';
const password = 'private-household-code';
const yaml = ({ kind = 'transactions', id = 'tx-sample', rest = '' } = {}) => `---\nhz_schema: 1\nhz_type: ${kind}\nhz_id: ${id}\namount: 20.15\n${rest}---\n\nnote\n`;

function memoryDatabase() {
  const values = new Map();
  const collection = name => ({ doc: id => ({ key: name + '/' + id, get: async () => ({ data: () => values.get(name + '/' + id) }) }) });
  return {
    collection,
    runTransaction: async callback => callback({
      get: ref => ref.get(),
      create: (ref, data) => values.set(ref.key, data),
      set: (ref, data) => values.set(ref.key, data),
      update: (ref, patch) => values.set(ref.key, { ...values.get(ref.key), ...patch }),
      delete: ref => values.delete(ref.key),
    }),
  };
}

function harness(files = [{ path: 'Transactions/tx-sample.md', text: yaml() }], pauseRead = async () => {}) {
  const db = memoryDatabase();
  const key = randomBytes(32);
  const sign = value => createHash('sha256').update(value).digest('hex');
  const seal = payload => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([cipher.update(JSON.stringify(payload)), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  };
  const unseal = source => {
    const value = Buffer.from(source, 'base64');
    const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
    cipher.setAuthTag(value.subarray(12, 28));
    return JSON.parse(Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]));
  };
  const reads = [];
  const route = createFinanceSharing({ db, origin, root: '/test', sign, seal, unseal,
    owner: async req => req.headers.cookie === 'app-owner' ? { id: 'owner-id', session: 'session-id', expires: Date.now() + 60_000 } : undefined,
    readFile: async () => '<html><head></head></html>',
    readFiles: async (...args) => { reads.push(args); await pauseRead(); return files; },
    send: (response, status, value) => Object.assign(response, { status, value }),
  });
  const request = async (path, { method = 'GET', body, cookie, source = origin } = {}) => {
    const headers = {};
    const response = { setHeader: (key, value) => { headers[key] = value; }, headers };
    try { await route({ method, headers: { origin: source, cookie } }, response, new URL(path, origin), () => body); }
    catch (error) { Object.assign(response, { status: error.statusCode, message: error.message }); }
    return response;
  };
  return { request, reads };
}

test('finance documents exclude unrelated paths, private metadata, and trash', () => {
  assert.equal(financePath('Settings/current.md'), false);
  assert.equal(financePath('Journal/private.md'), false);
  assert.equal(shareableFinanceFile('Transactions/tx-sample.md', yaml({ kind: 'notes' })), undefined);
  assert.equal(shareableFinanceFile('Transactions/tx-sample.md', yaml({ rest: 'deletedAt: 2026-12-02\n' })), undefined);
  const clean = shareableFinanceFile('Transactions/tx-sample.md', yaml({ rest: 'internal: private-data\nsubCategory: مصروف\n' }));
  assert.match(clean.text, /amount: 20\.15/);
  assert.match(clean.text, /subCategory:/);
  assert.match(clean.text, /\nnote/);
  assert.doesNotMatch(clean.text, /private-data/);
  const setting = shareableFinanceFile('Settings/finance.md', yaml({ kind: 'preferences', id: 'finance', rest: 'value:\n  food: essential\n  private: hidden\n' }));
  assert.match(setting.text, /food: essential/);
  assert.doesNotMatch(setting.text, /private|note/);
});

test('protected viewing supports refresh, rejects writes and stops immediately when revoked', async () => {
  const { request, reads } = harness();
  const mutate = body => request('/web/finance-share', { method: 'POST', cookie: 'app-owner', body });
  assert.equal((await request('/web/finance-share', { method: 'POST', body: { action: 'status' } })).status, 401);
  assert.equal((await request('/web/finance-share', { method: 'POST', source: 'https://bad.example', cookie: 'app-owner', body: { action: 'status' } })).status, 403);
  const { value } = await mutate({ action: 'create', password });
  const path = new URL(value.share.url).pathname;
  assert.equal((await request(path + '/snapshot')).status, 401);
  assert.equal((await request(path + '/unlock', { method: 'POST', body: { password: 'wrong-password' } })).status, 401);
  const opened = await request(path + '/unlock', { method: 'POST', body: { password } });
  assert.match(opened.headers['Set-Cookie'], /HttpOnly; SameSite=Strict/);
  const viewer = opened.headers['Set-Cookie'].split(';')[0];
  assert.equal((await request(path + '/snapshot', { cookie: viewer })).value.files.length, 1);
  assert.equal((await request(path + '/snapshot', { cookie: viewer })).status, 200);
  assert.deepEqual(reads, [['owner-id', 'session-id', ['finances']], ['owner-id', 'session-id', ['finances']]]);
  assert.equal((await request(path + '/snapshot', { method: 'POST', cookie: viewer })).status, 405);
  assert.equal((await request('/web/finance-share', { method: 'POST', cookie: viewer, body: { action: 'revoke' } })).status, 401);
  await mutate({ action: 'revoke' });
  assert.equal((await request(path + '/snapshot', { cookie: viewer })).status, 404);
});

test('only grants selected applications and updates an existing viewer session without changing the link', async () => {
  let started;
  let resume;
  const reading = new Promise(resolve => { started = resolve; });
  const wait = new Promise(resolve => { resume = resolve; });
  const { request, reads } = harness([{ path: 'Transactions/example.md' }, { path: 'Tasks/example.md' }, { path: 'Journal/private.md' }], async () => { started(); await wait; });
  const mutate = body => request('/web/finance-share', { method: 'POST', cookie: 'app-owner', body });
  const { value: { share } } = await mutate({ action: 'create', password, apps: ['tasks', 'finances'] });
  const path = new URL(share.url).pathname;
  const opened = await request(path + '/unlock', { method: 'POST', body: { password } });
  const viewer = opened.headers['Set-Cookie'].split(';')[0];
  const snapshot = request(path + '/snapshot', { cookie: viewer });
  await reading;
  assert.equal((await mutate({ action: 'update', url: share.url, apps: ['settings'] })).status, 400);
  assert.equal((await mutate({ action: 'update', url: share.url + 'stale', apps: ['tasks'] })).status, 404);
  assert.equal((await request('/web/finance-share', { method: 'POST', cookie: viewer, body: { action: 'update', url: share.url, apps: ['journal'] } })).status, 401);
  const updated = await mutate({ action: 'update', url: share.url, apps: ['tasks'] });
  assert.deepEqual(updated.value.share, { ...share, apps: ['tasks'] });
  resume();
  assert.deepEqual((await snapshot).value, { apps: ['tasks'], files: [{ path: 'Tasks/example.md' }] });
  assert.deepEqual((await request(path + '/snapshot', { cookie: viewer })).value.apps, ['tasks']);
  assert.deepEqual(reads.map(entry => entry[2]), [['tasks', 'finances'], ['tasks']]);
});

test('shared records scrub private file references and restrict every folder to its own app', () => {
  const source = yaml({ kind: 'tasks', id: 'task-1', rest: 'title: Test\nstatus: todo\npriority: high\ntags: [tag]\nsubtasks: [{title: sub, done: true, hidden: private}]\nattachments: [PRIVATE-ATTACHMENT]\nprojectId: PRIVATE-PROJECT\n' });
  assert.equal(shareableWorkspaceFile('Tasks/task-1.md', source, ['journal']), undefined);
  const task = shareableWorkspaceFile('Tasks/task-1.md', source, ['tasks']);
  assert.match(task.text, /title: sub/);
  assert.match(task.text, /\nnote/);
  assert.doesNotMatch(task.text, /private|PRIVATE/);
  assert.deepEqual(sharedDirectories(['library', 'habits']), ['Library', 'Reading Notes', 'Habits']);
});

test('unlock attempt limits are enforced before running a password check', async () => {
  const { request } = harness();
  const { value } = await request('/web/finance-share', { method: 'POST', cookie: 'app-owner', body: { action: 'create', password } });
  const path = new URL(value.share.url).pathname;
  for (let index = 0; index < 8; index++) {
    assert.equal((await request(path + '/unlock', { method: 'POST', body: { password: 'wrong' } })).status, 401);
  }
  assert.equal((await request(path + '/unlock', { method: 'POST', body: { password } })).status, 429);
});
