import { createHash, randomBytes } from 'node:crypto';

export const birthdayScope = 'https://www.googleapis.com/auth/calendar.app.created';
const api = 'https://www.googleapis.com/calendar/v3';
const calendarTitle = 'HZ Life OS · أعياد الميلاد';
const defaultZone = 'Africa/Cairo';
const hash = value => createHash('sha256').update(value).digest('hex');
const problem = (statusCode, message) => Object.assign(new Error(message), { statusCode });

function validBirthday(value) {
  if (typeof value !== 'string' || !/^\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date('2000-' + value + 'T12:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(5, 10) === value;
}

function localDate(now, zone) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = type => parts.find(part => part.type === type).value;
  return [value('year'), value('month'), value('day')].join('-');
}

export function birthdayEvent(name, birthday, timeZone, now = new Date()) {
  if (!validBirthday(birthday)) throw problem(400, 'تاريخ الميلاد غير صالح.');
  const today = localDate(now, timeZone);
  let year = Number(today.slice(0, 4));
  let date;
  do {
    date = year++ + '-' + birthday;
  } while (date < today || new Date(date + 'T12:00:00Z').toISOString().slice(0, 10) !== date);
  return {
    summary: 'عيد ميلاد ' + name,
    start: { dateTime: date + 'T09:00:00', timeZone },
    end: { dateTime: date + 'T09:15:00', timeZone },
    recurrence: ['RRULE:FREQ=YEARLY'],
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] },
    transparency: 'transparent', visibility: 'private',
  };
}

export function createBirthdayCalendar({ db, fetcher = fetch, now = () => new Date() }) {
  const calendars = db.collection('hzBirthdayCalendars');
  const events = db.collection('hzBirthdayEvents');

  async function google(token, method, path, body, allowed = []) {
    const response = await fetcher(api + path, {
      method, headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000),
    });
    if (allowed.includes(response.status)) return { status: response.status };
    if (response.status === 401 || response.status === 403) {
      const data = await response.json().catch(() => ({}));
      if (!data.error?.errors?.some(item => /rateLimit|quota/i.test(item.reason ?? ''))) {
        throw problem(403, 'جدّد ربط Google واسمح لـ HZ Life OS بإنشاء تقويم أعياد الميلاد.');
      }
    }
    if (!response.ok) throw problem(503, 'تعذّر تحديث أعياد الميلاد في Google Calendar دلوقتي.');
    return { status: response.status, data: response.status === 204 ? undefined : await response.json() };
  }

  async function lock(ref, work) {
    const lease = randomBytes(12).toString('hex');
    const state = await db.runTransaction(async tx => {
      const prior = (await tx.get(ref)).data() ?? {};
      if (prior.until > now().getTime()) throw problem(409, 'فيه مزامنة أعياد ميلاد جارية. جرّب مرة تانية.');
      tx.set(ref, { lease, until: now().getTime() + 60_000 }, { merge: true });
      return prior;
    });
    async function store(values) {
      await db.runTransaction(async tx => {
        if ((await tx.get(ref)).data()?.lease !== lease) throw problem(409, 'بدأت مزامنة أحدث.');
        tx.set(ref, values, { merge: true });
      });
    }
    try { return await work(state, store); }
    finally { await store({ lease: null, until: 0 }).catch(() => {}); }
  }

  async function calendar(accountKey, token, zone) {
    const ref = calendars.doc(accountKey);
    const existing = (await ref.get()).data()?.calendarId;
    if (existing) return existing;
    return lock(ref, async (state, store) => {
      if (state.calendarId) return state.calendarId;
      const result = await google(token, 'POST', '/calendars', { summary: calendarTitle, timeZone: zone });
      if (typeof result.data?.id !== 'string') throw problem(503, 'تعذّر إنشاء تقويم أعياد الميلاد.');
      await store({ calendarId: result.data.id });
      return result.data.id;
    });
  }

  return async function syncBirthday(account, token, row) {
    if (!row || typeof row.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/.test(row.id)) {
      throw problem(400, 'معرّف جهة التواصل غير صالح.');
    }
    const accountKey = hash(account.id);
    const ref = events.doc(hash(account.id + ':' + row.id));
    if (!row.birthday && !(await ref.get()).data()?.eventId) return { synced: true };
    const enabled = Boolean(row.birthday);
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    if (enabled && (!name || name.length > 120 || !validBirthday(row.birthday))) throw problem(400, 'راجع اسم الشخص وتاريخ الميلاد.');
    const zone = typeof row.timeZone === 'string' && /^[A-Za-z0-9_+./-]{1,80}$/.test(row.timeZone) ? row.timeZone : defaultZone;
    try { localDate(now(), zone); } catch { throw problem(400, 'منطقة التوقيت غير صالحة.'); }
    return lock(ref, async (state, store) => {
      if (!enabled && !state.eventId) return { synced: true };
      const signature = enabled ? hash(JSON.stringify([name, row.birthday, zone])) : '';
      if (enabled && state.signature === signature && state.eventId) return { synced: true };
      const calendarId = await calendar(accountKey, token, zone);
      const path = '/calendars/' + encodeURIComponent(calendarId) + '/events';
      if (!enabled) {
        await google(token, 'DELETE', path + '/' + state.eventId, undefined, [404, 410]);
        await store({ eventId: null, signature: null, birthday: null, firstDate: null });
        return { synced: true };
      }
      const event = birthdayEvent(name, row.birthday, zone, now());
      if (state.birthday === row.birthday && state.firstDate) {
        event.start.dateTime = state.firstDate + 'T09:00:00';
        event.end.dateTime = state.firstDate + 'T09:15:00';
      }
      let id = state.eventId;
      if (id && state.signature) {
        const result = await google(token, 'PUT', path + '/' + id, event, [404, 410]);
        if (result.status === 404 || result.status === 410) id = undefined;
      }
      if (!id || !state.signature) {
        id ||= 'hz' + randomBytes(16).toString('hex');
        await store({ eventId: id, signature: null });
        const result = await google(token, 'POST', path, { ...event, id }, [409]);
        if (result.status === 409) await google(token, 'PUT', path + '/' + id, event);
      }
      await store({ eventId: id, signature, birthday: row.birthday, firstDate: event.start.dateTime.slice(0, 10) });
      return { synced: true };
    });
  };
}
