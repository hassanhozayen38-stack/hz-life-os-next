import assert from 'node:assert/strict';
import test from 'node:test';
import { contactsScope, createGoogleContacts } from './contacts.mjs';

function response(status, body) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

test('lists paginated Google Contacts with multiple phones, emails, and birthdays', async () => {
  const urls = [];
  const api = createGoogleContacts({
    fetcher: async url => {
      urls.push(String(url));
      if (!String(url).includes('pageToken=')) {
        return response(200, {
          connections: [{
            resourceName: 'people/c1',
            etag: 'e1',
            names: [{ displayName: 'نبيل أحمد', metadata: { primary: true } }],
            phoneNumbers: [{ value: '+201012345678', type: 'mobile' }, { value: '0223456789', type: 'work' }],
            emailAddresses: [{ value: 'nabil@example.com', type: 'home' }],
            birthdays: [{ date: { year: 1995, month: 4, day: 9 } }],
          }],
          nextPageToken: 'p2',
        });
      }
      return response(200, {
        connections: [{
          resourceName: 'people/c2',
          etag: 'e2',
          names: [{ givenName: 'سارة' }],
          phoneNumbers: [{ value: '01111111111', type: 'home' }],
        }],
      });
    },
  });

  assert.equal(contactsScope, 'https://www.googleapis.com/auth/contacts');
  const list = await api.list('tok');
  assert.equal(urls.length, 2);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], {
    resourceName: 'people/c1',
    etag: 'e1',
    name: 'نبيل أحمد',
    phones: [{ value: '+201012345678', label: 'جوال' }, { value: '0223456789', label: 'عمل' }],
    emails: [{ value: 'nabil@example.com', label: 'شخصي' }],
    birthday: '04-09',
    birthYear: 1995,
  });
  assert.equal(list[1].phones[0].label, 'منزل');
});

test('creates new Google Contacts and updates linked contacts using fresh etag', async () => {
  const calls = [];
  const api = createGoogleContacts({
    fetcher: async (url, init) => {
      calls.push({ url: String(url), method: init.method, body: init.body && JSON.parse(init.body) });
      if (String(url).includes(':createContact')) {
        return response(200, {
          resourceName: 'people/c99',
          etag: 'e99',
          names: [{ displayName: 'أحمد علي' }],
          phoneNumbers: [{ value: '01000000001', type: 'mobile' }, { value: '01200000002', type: 'work' }],
          emailAddresses: [{ value: 'ahmed@work.test', type: 'work' }],
        });
      }
      if (init.method === 'GET') {
        return response(200, { resourceName: 'people/c99', etag: 'etag-fresh' });
      }
      return response(200, {
        resourceName: 'people/c99',
        etag: 'etag-updated',
        names: [{ displayName: 'أحمد علي' }],
        phoneNumbers: [{ value: '01000000001', type: 'mobile' }],
        emailAddresses: [{ value: 'ahmed@work.test', type: 'work' }],
      });
    },
  });

  const created = await api.upsert('tok', {
    name: 'أحمد علي',
    phones: [{ value: '01000000001', label: 'جوال' }, { value: '01200000002', label: 'عمل' }],
    emails: [{ value: 'ahmed@work.test', label: 'عمل' }],
  });
  assert.equal(created.resourceName, 'people/c99');
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body.phoneNumbers, [
    { value: '01000000001', type: 'mobile' },
    { value: '01200000002', type: 'work' },
  ]);

  const updated = await api.upsert('tok', {
    resourceName: 'people/c99',
    name: 'أحمد علي',
    phones: [{ value: '01000000001', label: 'جوال' }],
    emails: [{ value: 'ahmed@work.test', label: 'عمل' }],
  });
  assert.equal(updated.etag, 'etag-updated');
  assert.equal(calls[2].method, 'PATCH');
  assert.equal(calls[2].body.etag, 'etag-fresh');
});

test('maps missing Google Contacts scope to a clear 403 permission error', async () => {
  const api = createGoogleContacts({
    fetcher: async () => response(403, { error: { errors: [{ reason: 'insufficientPermissions' }] } }),
  });
  await assert.rejects(() => api.list('tok'), error => error.statusCode === 403 && /جهات اتصال Google/.test(error.message));
});
