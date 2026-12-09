import assert from 'node:assert/strict';
import test from 'node:test';
import { classifySyncError, isAppsScriptTransportError } from './syncErrors';

test('detects expired Google Apps Script iframe session errors and requests a top-level reload', () => {
  for (const raw of [
    '',
    'ScriptError: Authorization is required to perform that action.',
    "We're sorry, a server error occurred. Please wait a bit and try again.",
    'NetworkError: Failed to fetch',
    'تعذر تنفيذ طلب Google (401)',
  ]) {
    assert.equal(isAppsScriptTransportError(raw), true, `expected transport error for: ${raw}`);
    const classified = classifySyncError(new Error(raw), { isAppsScript: true, hasSharedLink: true });
    assert.equal(classified.action, 'reload');
    assert.match(classified.message, /انتهت جلسة Google Apps Script/);
  }
});

test('keeps relink action when OAuth refresh grant is revoked', () => {
  const classified = classifySyncError(new Error('جدّد ربط حساب Google من الإعدادات.'), {
    isAppsScript: true,
    hasSharedLink: true,
  });
  assert.equal(classified.action, 'relink');
  assert.equal(classified.message, 'جدّد ربط حساب Google من الإعدادات.');
});

test('preserves normal Arabic Drive retry errors without forcing a full reload', () => {
  const message = 'تغيّر ملف Drive أثناء المزامنة. ستُعاد المحاولة.';
  assert.equal(isAppsScriptTransportError(message), false);
  const classified = classifySyncError(new Error(message), { isAppsScript: true });
  assert.equal(classified.action, undefined);
  assert.equal(classified.message, message);
});

test('classifies Cloud Run 401 session errors as relink', () => {
  const error = Object.assign(new Error('Unauthorized'), { status: 401 });
  const classified = classifySyncError(error, { isCloudWeb: true });
  assert.equal(classified.action, 'relink');
  assert.match(classified.message, /انتهت جلسة تسجيل الدخول/);
});
