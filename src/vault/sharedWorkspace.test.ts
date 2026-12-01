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
  const context = {
    SHARED_BROKER: broker,
    PropertiesService: { getUserProperties: () => ({
      getProperty: properties.get.bind(properties),
      setProperty: properties.set.bind(properties),
      deleteProperty: properties.delete.bind(properties),
    }) },
    Session: { getActiveUser: () => ({ getEmail: () => owner }) },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/deploy/exec' }) },
    HtmlService: { createTemplateFromFile: () => ({
      bootstrap: '{}',
      evaluate() { return this; },
      setTitle() { return this; },
      addMetaTag() { return JSON.parse(this.bootstrap); },
    }) },
    UrlFetchApp: { fetch(url: string, options: { payload: string; followRedirects: boolean }) {
      assert.equal(options.followRedirects, false);
      const data = JSON.parse(options.payload);
      let result;
      if (url === broker + '/oauth/start') {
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
});
