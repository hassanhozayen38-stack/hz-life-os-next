import assert from 'node:assert/strict';
import test from 'node:test';
import { isAllowedGoogleEmail, isValidGasRedirectUri, parseAllowedEmails, privacyPolicyHtml, termsOfServiceHtml } from './legal.mjs';

test('parseAllowedEmails and isAllowedGoogleEmail support wildcard multi-user mode and explicit allowlists', () => {
  const open = parseAllowedEmails('*');
  assert.equal(open.allowAll, true);
  assert.equal(isAllowedGoogleEmail('anyone@gmail.com', open), true);
  assert.equal(isAllowedGoogleEmail('esraa.hassanali.16@gmail.com', open), true);
  assert.equal(isAllowedGoogleEmail('not-an-email', open), false);

  const restricted = parseAllowedEmails('Owner@Example.com, Friend@Example.com ');
  assert.equal(restricted.allowAll, false);
  assert.equal(isAllowedGoogleEmail('owner@example.com', restricted), true);
  assert.equal(isAllowedGoogleEmail('friend@example.com', restricted), true);
  assert.equal(isAllowedGoogleEmail('stranger@example.com', restricted), false);
});

test('privacyPolicyHtml and termsOfServiceHtml include Google OAuth verification disclosures', () => {
  const privacy = privacyPolicyHtml({
    origin: 'https://hz-life-os-992900006219.us-central1.run.app',
    contactEmail: 'hassanhozayen38@gmail.com',
  });
  assert.match(privacy, /Google API Services User Data Policy/);
  assert.match(privacy, /Limited Use/);
  assert.match(privacy, /drive\.file/);
  assert.match(privacy, /calendar\.events\.readonly/);
  assert.match(privacy, /calendar\.app\.created/);
  assert.match(privacy, /auth\/contacts/);
  assert.match(privacy, /photospicker\.mediaitems\.readonly/);
  assert.match(privacy, /hassanhozayen38@gmail\.com/);

  const terms = termsOfServiceHtml({
    origin: 'https://hz-life-os-992900006219.us-central1.run.app',
    contactEmail: 'hassanhozayen38@gmail.com',
  });
  assert.match(terms, /Terms of Service — HZ Life OS/);
  assert.match(terms, /href="\/privacy"/);
});

test('isValidGasRedirectUri only permits exact Google Apps Script deployment /exec URLs', () => {
  assert.equal(isValidGasRedirectUri('https://script.google.com/macros/s/AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M/exec'), true);
  assert.equal(isValidGasRedirectUri('https://evil.example/oauth/callback'), false);
  assert.equal(isValidGasRedirectUri('https://script.google.com/macros/s/short/exec'), false);
  assert.equal(isValidGasRedirectUri('http://script.google.com/macros/s/AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M/exec'), false);
});
