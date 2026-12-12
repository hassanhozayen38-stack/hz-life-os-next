import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('Apps Script keeps its original workspace until the same-account Cloud Run link is activated', () => {
  const owner = 'owner@example.test';
  const properties = new Map<string, string>();
  const ticket = 't'.repeat(43);
  const secret = 's'.repeat(43);
  const refreshToken = 'server-only-refresh';
  const broker = 'https://broker.example.test';
  let authorizedEmail = 'other@example.test';
  let originalRecord = 'original';
  let cloudRecord = 'different';
  const trashedFolders: string[] = [];
  const context = {
    SHARED_BROKER: broker,
    PropertiesService: { getUserProperties: () => ({
      getProperty: properties.get.bind(properties),
      setProperty: properties.set.bind(properties),
      deleteProperty: properties.delete.bind(properties),
    }) },
    Session: { getActiveUser: () => ({ getEmail: () => owner }) },
    ScriptApp: {
      getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/deploy/exec' }),
      getOAuthToken: () => 'legacy-token',
    },
    LockService: { getUserLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: { createTemplateFromFile: () => ({
      bootstrap: '{}',
      evaluate() { return this; },
      setTitle() { return this; },
      addMetaTag() { return JSON.parse(this.bootstrap); },
    }) },
    UrlFetchApp: { fetch(url: string, options: { payload?: string; followRedirects?: boolean; method?: string; headers?: Record<string, string> }) {
      const data = options.payload && JSON.parse(options.payload);
      const endpoint = new URL(url);
      let result;
      if (endpoint.hostname === 'www.googleapis.com') {
        const workspace = options.headers?.Authorization === 'Bearer legacy-token' ? 'legacy' : 'cloud';
        const file = endpoint.pathname.split('/').at(-1);
        if (file === 'files') {
          const folders = endpoint.searchParams.get('q')?.includes('mimeType');
          const files = [{ id: workspace + '-record', name: 'record.md' }];
          if (workspace === 'legacy') files.push({ id: 'old-photo-reference', name: 'old.jpg' });
          result = { files: folders ? [{ id: workspace + '-folder' }] : files };
        } else if (file === 'legacy-folder') {
          if (options.method === 'patch') {
            assert.equal(workspace, 'legacy');
            assert.equal(data.trashed, true);
            trashedFolders.push(file);
            result = { id: file, trashed: true };
          } else {
            result = { ownedByMe: true, capabilities: { canTrash: true }, trashed: false };
          }
        } else {
          const value = file === 'legacy-record' ? originalRecord : cloudRecord;
          return { getResponseCode: () => 200, getContentText: () => value };
        }
      } else if (url === broker + '/oauth/start') {
        assert.equal(options.followRedirects, false);
        result = { ticket, secret, authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=' + ticket };
      } else if (url === broker + '/oauth/poll') {
        assert.equal(data.ticket, ticket);
        assert.equal(data.secret, secret);
        result = { status: 'authorized', session: { account: { id: authorizedEmail }, refreshToken } };
      } else {
        assert.equal(url, broker + '/oauth/refresh');
        assert.equal(data.refreshToken, refreshToken);
        result = { accessToken: 'short-lived', expiresIn: 3600 };
      }
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify(result) };
    } },
  };
  const code = readFileSync(new URL('../../platforms/apps-script/Code.gs', import.meta.url), 'utf8');
  const { doGet, hzRpc } = runInNewContext(code + '\n;({ doGet, hzRpc })', context);
  assert.equal(doGet().shared, false);
  assert.equal(doGet({ parameter: { workspace: 'shared' } }).linkRequired, true);
  assert.throws(() => hzRpc('shared.start', authorizedEmail, null), /حساب Google تغيّر/);
  assert.match(hzRpc('shared.start', owner, null), /accounts\.google\.com/);
  assert.throws(() => hzRpc('shared.finish', owner, null), /نفس حساب Google/);
  assert.equal(properties.has('hzSharedSession'), false);
  authorizedEmail = owner;
  hzRpc('shared.start', owner, null);
  assert.equal(hzRpc('shared.finish', owner, null), 'authorized');
  assert.equal(doGet().shared, false);
  assert.equal(doGet({ parameter: { workspace: 'shared' } }).linkRequired, false);
  assert.throws(() => hzRpc('shared.broker', owner, { path: '/oauth/poll' }), /غير مدعوم/);
  assert.equal(hzRpc('shared.access', owner, null).refreshToken, undefined);
  assert.equal(hzRpc('shared.activate', owner, null), true);
  assert.equal(doGet().shared, true);
  assert.equal(doGet({ parameter: { workspace: 'legacy' } }).shared, false);
  assert.throws(() => hzRpc('shared.retireLegacy', owner, null), /سجلات مختلفة أو ناقصة/);
  assert.deepEqual(trashedFolders, []);
  originalRecord = cloudRecord = 'original old-photo-reference';
  assert.throws(() => hzRpc('shared.retireLegacy', owner, null), /ملف قديم مرتبط/);
  assert.deepEqual(trashedFolders, []);
  originalRecord = 'original';
  cloudRecord = 'original';
  assert.equal(hzRpc('shared.retireLegacy', owner, null).verifiedRecords, 1);
  assert.equal(hzRpc('shared.retireLegacy', owner, null).retired, true);
  assert.deepEqual(trashedFolders, ['legacy-folder']);
  assert.equal(doGet({ parameter: { workspace: 'legacy' } }).legacyClosed, true);
  assert.throws(() => hzRpc('drive.list', owner, null), /مجلد Apps Script القديم موجود في سلة/);
});

test('Apps Script sharedBroker_ reports non-JSON Cloud Run gateway errors cleanly', () => {
  const owner = 'owner@example.test';
  const properties = new Map<string, string>([
    ['hzSharedSession', JSON.stringify({ account: { id: owner }, refreshToken: 'token' })],
  ]);
  const context = {
    SHARED_BROKER: 'https://broker.example.test',
    PropertiesService: { getUserProperties: () => ({
      getProperty: properties.get.bind(properties),
      setProperty: properties.set.bind(properties),
      deleteProperty: properties.delete.bind(properties),
    }) },
    Session: { getActiveUser: () => ({ getEmail: () => owner }) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 502, getContentText: () => '<html>Bad Gateway</html>' }) },
  };
  const code = readFileSync(new URL('../../platforms/apps-script/Code.gs', import.meta.url), 'utf8');
  const { hzRpc } = runInNewContext(code + '\n;({ hzRpc })', context);
  assert.throws(() => hzRpc('shared.access', owner, null), /تعذر الاتصال بمساحة Cloud Run \(502\)/);
});

test('Apps Script routes OAuth callback through doGet without touching run.app in the browser', () => {
  const owner = 'owner@example.test';
  const gasUrl = 'https://script.google.com/macros/s/deploy/exec';
  const properties = new Map<string, string>();
  const calls: Array<{ url: string; payload: Record<string, unknown> }> = [];
  const context = {
    SHARED_BROKER: 'https://broker.example.test',
    PropertiesService: { getUserProperties: () => ({
      getProperty: properties.get.bind(properties),
      setProperty: properties.set.bind(properties),
      deleteProperty: properties.delete.bind(properties),
    }) },
    Session: { getActiveUser: () => ({ getEmail: () => owner }) },
    ScriptApp: {
      getService: () => ({ getUrl: () => gasUrl }),
      getOAuthToken: () => 'legacy-token',
    },
    HtmlService: {
      createHtmlOutput(html: string) {
        return {
          html,
          setTitle() { return this; },
          addMetaTag() { return this; },
        };
      },
    },
    UrlFetchApp: {
      fetch(url: string, options: { payload?: string }) {
        const payload = options.payload ? JSON.parse(options.payload) : {};
        calls.push({ url, payload });
        if (url.endsWith('/oauth/start')) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              ticket: 't'.repeat(43),
              secret: 's'.repeat(43),
              authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=' + 't'.repeat(43),
            }),
          };
        }
        if (url.endsWith('/oauth/poll')) {
          return {
            getResponseCode: () => 200,
            getContentText: () => JSON.stringify({
              status: 'authorized',
              session: { account: { id: owner, email: owner }, refreshToken: 'fresh-refresh-token' },
            }),
          };
        }
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            status: 'authorized',
            message: 'تم تفويض حساب Google. يمكنك العودة إلى HZ Life OS.',
          }),
        };
      },
    },
  };
  const code = readFileSync(new URL('../../platforms/apps-script/Code.gs', import.meta.url), 'utf8');
  const { doGet, hzRpc } = runInNewContext(code + '\n;({ doGet, hzRpc })', context);
  hzRpc('shared.start', owner, null);
  assert.equal(calls[0].url, 'https://broker.example.test/oauth/start');
  assert.equal(calls[0].payload.redirectUri, gasUrl);

  const page = doGet({ parameter: { state: 't'.repeat(43), code: 'auth-code-123' } });
  assert.equal(calls[1].url, 'https://broker.example.test/oauth/gas-callback');
  assert.deepEqual(calls[1].payload, { ticket: 't'.repeat(43), code: 'auth-code-123', error: '' });
  assert.match(page.html, /تم تفويض حساب Google/);
  assert.match(page.html, /workspace=shared/);
  // Session is already persisted immediately during doGet callback, and polling shared.finish from tab 1 also returns authorized.
  assert.equal(JSON.parse(properties.get('hzSharedSession') ?? '{}').refreshToken, 'fresh-refresh-token');
  assert.equal(hzRpc('shared.finish', owner, null), 'authorized');
});
