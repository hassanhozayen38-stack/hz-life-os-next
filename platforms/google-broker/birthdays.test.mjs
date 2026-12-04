import assert from 'node:assert/strict';
import test from 'node:test';
import { birthdayEvent, createBirthdayCalendar } from './birthdays.mjs';

const dbFixture = () => {
  const data = new Map();
  const createRef = name => ({
    get: async () => ({ data: () => data.get(name) }),
    set: (value, options) => data.set(name, options.merge ? { ...data.get(name), ...value } : value),
  });
  return {
    collection: collection => ({ doc: id => createRef(collection + '/' + id) }),
    runTransaction: action => action({ get: ref => ref.get(), set: (ref, data, options) => ref.set(data, options) }),
  };
};

test('creates a private yearly Google Calendar event with a same-day popup and preserves leap days', () => {
  const event = birthdayEvent('Synthetic Person', '02-29', 'Africa/Cairo', new Date('2026-12-04T12:00:00Z'));
  assert.equal(event.start.dateTime, '2028-02-29T09:00:00');
  assert.equal(event.start.timeZone, 'Africa/Cairo');
  assert.deepEqual(event.recurrence, ['RRULE:FREQ=YEARLY']);
  assert.deepEqual(event.reminders, { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] });
  assert.equal(event.visibility, 'private');
  assert.equal(event.attendees, undefined);
  assert.throws(() => birthdayEvent('Invalid', '11-31', 'Africa/Cairo'), /غير صالح/);
});

test('retries do not duplicate birthdays, changing the contact updates the existing event, and clearing it removes only that event', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    const path = new URL(url).pathname;
    const body = options.body && JSON.parse(options.body);
    calls.push({ path, method: options.method, body });
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    return Response.json({ id: path.endsWith('/calendars') ? 'app-calendar@example.test' : 'recorded' });
  };
  const sync = createBirthdayCalendar({ db: dbFixture(), fetcher, now: () => new Date('2026-12-04T12:00:00Z') });
  const account = { id: 'test@example.test' };
  const contact = { id: 'person-a', name: 'Synthetic Person', birthday: '12-21', timeZone: 'Africa/Cairo', email: 'private@example.test' };
  await sync(account, 'token', contact);
  await sync(account, 'token', contact);
  assert.deepEqual(calls.map(call => call.method), ['POST', 'POST']);
  const eventId = calls[1].body.id;
  assert.equal(calls[1].body.summary, 'عيد ميلاد Synthetic Person');
  assert.ok(!JSON.stringify(calls).includes('private@example.test'));
  await sync(account, 'token', { ...contact, name: 'Renamed' });
  assert.ok(calls.at(-1).path.endsWith('/' + eventId));
  assert.equal(calls.at(-1).method, 'PUT');
  await sync(account, 'token', { id: contact.id });
  assert.ok(calls.at(-1).path.endsWith('/' + eventId));
  assert.equal(calls.at(-1).method, 'DELETE');
  await sync(account, 'token', contact);
  assert.equal(calls.filter(call => call.path.endsWith('/calendars')).length, 1);
  assert.notEqual(calls.at(-1).body.id, eventId);
});

test('a read-only Calendar session surfaces the Google permission requirement', async () => {
  const sync = createBirthdayCalendar({ db: dbFixture(), fetcher: async () => Response.json({
    error: { status: 'PERMISSION_DENIED', errors: [{ reason: 'insufficientPermissions' }] },
  }, { status: 403 }) });
  await assert.rejects(sync({ id: 'test@example.test' }, 'readonly', {
    id: 'person-a', name: 'Test', birthday: '12-21',
  }), { statusCode: 403, message: /جدّد ربط Google/ });
});
