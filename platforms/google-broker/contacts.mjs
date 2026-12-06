export const contactsScope = 'https://www.googleapis.com/auth/contacts';
const api = 'https://people.googleapis.com/v1';
const personFields = 'names,phoneNumbers,emailAddresses,birthdays,metadata';
const problem = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const validResourceName = value => typeof value === 'string' && /^people\/[A-Za-z0-9._-]{1,120}$/.test(value);

function toGooglePhoneType(label) {
  switch (String(label ?? '').trim().toLowerCase()) {
    case 'عمل': case 'work': return 'work';
    case 'منزل': case 'بيت': case 'home': return 'home';
    case 'أخرى': case 'other': return 'other';
    default: return 'mobile';
  }
}

function fromGooglePhoneType(type) {
  switch (String(type ?? '').trim().toLowerCase()) {
    case 'work': return 'عمل';
    case 'home': return 'منزل';
    case 'other': return 'أخرى';
    default: return 'جوال';
  }
}

function toGoogleEmailType(label) {
  switch (String(label ?? '').trim().toLowerCase()) {
    case 'عمل': case 'work': return 'work';
    case 'أخرى': case 'other': return 'other';
    default: return 'home';
  }
}

function fromGoogleEmailType(type) {
  switch (String(type ?? '').trim().toLowerCase()) {
    case 'work': return 'عمل';
    case 'other': return 'أخرى';
    default: return 'شخصي';
  }
}

function parseBirthdayParts(birthday, birthYear) {
  if (typeof birthday !== 'string' || !/^\d{2}-\d{2}$/.test(birthday)) return undefined;
  const month = Number(birthday.slice(0, 2));
  const day = Number(birthday.slice(3, 5));
  const probe = new Date(Date.UTC(2000, month - 1, day, 12));
  if (probe.getUTCMonth() + 1 !== month || probe.getUTCDate() !== day) return undefined;
  const year = Number.isInteger(birthYear) && birthYear >= 1900 && birthYear <= 2100 ? birthYear : undefined;
  return { month, day, ...(year ? { year } : {}) };
}

export function normalizeGooglePerson(person) {
  if (!person || !validResourceName(person.resourceName)) return undefined;
  const nameEntry = person.names?.find(entry => entry.metadata?.primary) ?? person.names?.[0];
  const name = String(nameEntry?.displayName ?? [nameEntry?.givenName, nameEntry?.familyName].filter(Boolean).join(' ')).trim();
  const phones = (person.phoneNumbers ?? [])
    .filter(entry => typeof entry?.value === 'string' && entry.value.trim())
    .map(entry => ({ value: entry.value.trim(), label: fromGooglePhoneType(entry.type) }));
  const emails = (person.emailAddresses ?? [])
    .filter(entry => typeof entry?.value === 'string' && entry.value.trim())
    .map(entry => ({ value: entry.value.trim(), label: fromGoogleEmailType(entry.type) }));
  const birthdayEntry = person.birthdays?.find(entry => entry?.date?.month && entry?.date?.day);
  const birthday = birthdayEntry?.date
    ? `${String(birthdayEntry.date.month).padStart(2, '0')}-${String(birthdayEntry.date.day).padStart(2, '0')}`
    : undefined;
  const birthYear = Number.isInteger(birthdayEntry?.date?.year) && birthdayEntry.date.year > 0
    ? birthdayEntry.date.year
    : undefined;
  if (!name && !phones.length && !emails.length) return undefined;
  return {
    resourceName: person.resourceName,
    etag: typeof person.etag === 'string' ? person.etag : undefined,
    name: name || phones[0]?.value || emails[0]?.value || 'جهة اتصال',
    phones,
    emails,
    ...(birthday ? { birthday } : {}),
    ...(birthYear ? { birthYear } : {}),
  };
}

function splitName(fullName) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { givenName: fullName.trim() };
  return { givenName: parts[0], familyName: parts.slice(1).join(' ') };
}

function sanitizeList(rows, maxLength, mapper) {
  if (!Array.isArray(rows)) return [];
  const seen = new Set();
  const result = [];
  for (const row of rows.slice(0, 12)) {
    const value = typeof row === 'string' ? row.trim() : typeof row?.value === 'string' ? row.value.trim() : '';
    if (!value || value.length > maxLength) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(mapper(value, typeof row === 'object' ? row?.label : undefined));
  }
  return result;
}

export function createGoogleContacts({ fetcher = fetch } = {}) {
  async function google(token, method, path, body, allowed = []) {
    const response = await fetcher(api + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    if (allowed.includes(response.status)) return { status: response.status };
    if (response.status === 401 || response.status === 403) {
      const data = await response.json().catch(() => ({}));
      const reason = data.error?.errors?.map(item => item.reason ?? '').join(' ') ?? '';
      if (!/rateLimit|quota/i.test(reason)) {
        throw problem(403, 'جدّد ربط Google واسمح لـ HZ Life OS بالوصول إلى جهات اتصال Google.');
      }
    }
    if (!response.ok) throw problem(503, 'تعذّر الاتصال بـ Google Contacts دلوقتي.');
    return { status: response.status, data: response.status === 204 ? undefined : await response.json() };
  }

  async function list(token) {
    const contacts = [];
    let pageToken;
    for (let page = 0; page < 15; page++) {
      const query = new URLSearchParams({
        personFields,
        pageSize: '1000',
        sortOrder: 'FIRST_NAME_ASCENDING',
        ...(pageToken ? { pageToken } : {}),
      });
      const result = await google(token, 'GET', '/people/me/connections?' + query);
      for (const person of result.data?.connections ?? []) {
        const normalized = normalizeGooglePerson(person);
        if (normalized) contacts.push(normalized);
      }
      pageToken = result.data?.nextPageToken;
      if (!pageToken) break;
    }
    return contacts;
  }

  async function upsert(token, input) {
    if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120) {
      throw problem(400, 'اكتب اسم جهة اتصال صالح.');
    }
    const resourceName = validResourceName(input.resourceName) ? input.resourceName : undefined;
    const phoneNumbers = sanitizeList(input.phones, 40, (value, label) => ({ value, type: toGooglePhoneType(label) }));
    const emailAddresses = sanitizeList(input.emails, 254, (value, label) => ({ value, type: toGoogleEmailType(label) }));
    const birthdayDate = parseBirthdayParts(input.birthday, input.birthYear);
    const body = {
      names: [splitName(input.name)],
      phoneNumbers,
      emailAddresses,
      ...(birthdayDate ? { birthdays: [{ date: birthdayDate }] } : {}),
    };

    if (resourceName) {
      const current = await google(token, 'GET', '/' + resourceName + '?personFields=' + encodeURIComponent(personFields), undefined, [404]);
      if (current.status !== 404 && current.data?.etag) {
        const fields = ['names', 'phoneNumbers', 'emailAddresses', ...(birthdayDate ? ['birthdays'] : [])];
        const updateQuery = new URLSearchParams({
          updatePersonFields: fields.join(','),
          personFields,
        });
        const updated = await google(token, 'PATCH', '/' + resourceName + ':updateContact?' + updateQuery, {
          ...body,
          etag: current.data.etag,
        });
        return normalizeGooglePerson(updated.data);
      }
    }

    const created = await google(token, 'POST', '/people:createContact?personFields=' + encodeURIComponent(personFields), body);
    return normalizeGooglePerson(created.data);
  }

  return { list, upsert };
}
