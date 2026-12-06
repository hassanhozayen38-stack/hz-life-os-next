import type { ContactEmail, ContactPhone, ContactRelation, PersonItem } from '../types/lifeos';
import { parsePersonBirthday } from './birthdays';
import { shiftIsoDate, TODAY_ISO } from './lifeOsLogic';
import { arabicDigits, wholeNumber } from './taskReminders';

export const contactCategories = ['زميل عمل', 'قريب', 'صديق', 'عميل', 'عائلة', 'صديق مقرب', 'مرشد'] as const satisfies readonly ContactRelation[];
export const phoneLabels = ['جوال', 'عمل', 'منزل', 'أخرى'] as const;
export const emailLabels = ['شخصي', 'عمل', 'أخرى'] as const;
export type ContactDetails = Omit<PersonItem, 'id' | 'logs' | 'linkedProjectId' | 'linkedTaskId'>;

export function contactRelations(person: Pick<PersonItem, 'relation' | 'relations'>): ContactRelation[] {
  const saved = Array.isArray(person.relations) ? person.relations
    : person.relation === 'غير مصنّف' || !person.relation ? [] : [person.relation];
  const normalized = new Set(saved.map(value => value === 'عمل' ? 'زميل عمل' : value));
  return contactCategories.filter(value => normalized.has(value));
}

export function normalizeNameKey(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/gu, '')
    .replace(/[أإآ]/gu, 'ا')
    .replace(/ة/gu, 'ه')
    .replace(/ى/gu, 'ي')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase();
}

export function normalizePhoneKey(phone: string): string {
  const digits = arabicDigits(phone).replace(/[^0-9]/g, '').replace(/^00/, '');
  if (!digits) return '';
  // Normalize Egyptian numbers (+2010... / 2010... / 010...) to the same 10-digit suffix.
  if (digits.startsWith('20') && digits.length === 12) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11 && digits[1] === '1') return digits.slice(1);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeEmailKey(email: string): string {
  return email.trim().toLocaleLowerCase();
}

export function dedupePhones(entries: readonly ContactPhone[]): ContactPhone[] {
  const seen = new Set<string>();
  const result: ContactPhone[] = [];
  for (const entry of entries) {
    const value = entry.value.trim();
    if (!value) continue;
    const key = normalizePhoneKey(value) || value.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ value, ...(entry.label?.trim() ? { label: entry.label.trim() } : {}) });
  }
  return result;
}

export function dedupeEmails(entries: readonly ContactEmail[]): ContactEmail[] {
  const seen = new Set<string>();
  const result: ContactEmail[] = [];
  for (const entry of entries) {
    const value = entry.value.trim();
    if (!value) continue;
    const key = normalizeEmailKey(value);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ value, ...(entry.label?.trim() ? { label: entry.label.trim() } : {}) });
  }
  return result;
}

export function contactPhones(person: Pick<PersonItem, 'phones' | 'phone' | 'phoneOrEmail'>): ContactPhone[] {
  const rows: ContactPhone[] = [];
  if (Array.isArray(person.phones)) {
    for (const item of person.phones) {
      if (item && typeof item.value === 'string') rows.push(item);
    }
  }
  if (person.phone) rows.push({ value: person.phone });
  if (person.phoneOrEmail && !person.phoneOrEmail.includes('@')) rows.push({ value: person.phoneOrEmail });
  return dedupePhones(rows);
}

export function contactEmails(person: Pick<PersonItem, 'emails' | 'email' | 'phoneOrEmail'>): ContactEmail[] {
  const rows: ContactEmail[] = [];
  if (Array.isArray(person.emails)) {
    for (const item of person.emails) {
      if (item && typeof item.value === 'string') rows.push(item);
    }
  }
  if (person.email) rows.push({ value: person.email });
  if (person.phoneOrEmail && person.phoneOrEmail.includes('@')) rows.push({ value: person.phoneOrEmail });
  return dedupeEmails(rows);
}

export const contactPhone = (person: { phone?: string; phones?: ContactPhone[]; phoneOrEmail?: string }) =>
  contactPhones(person)[0]?.value ?? '';

export const contactEmail = (person: Pick<PersonItem, 'email' | 'emails' | 'phoneOrEmail'>) =>
  contactEmails(person)[0]?.value ?? '';

export const isFollowUpDue = (person: Pick<PersonItem, 'nextFollowUpDate'>, today = TODAY_ISO) =>
  Boolean(person.nextFollowUpDate && person.nextFollowUpDate <= today);

export function contactDraft(existing?: PersonItem, fallback?: { name?: string; phone?: string }) {
  const existingPhones = existing ? contactPhones(existing) : fallback?.phone ? [{ value: fallback.phone, label: 'جوال' }] : [];
  const existingEmails = existing ? contactEmails(existing) : [];
  return {
    name: existing?.name ?? fallback?.name ?? '',
    phones: existingPhones.length ? existingPhones.map(item => ({ value: item.value, label: item.label ?? 'جوال' })) : [{ value: '', label: 'جوال' }],
    emails: existingEmails.length ? existingEmails.map(item => ({ value: item.value, label: item.label ?? 'شخصي' })) : [{ value: '', label: 'شخصي' }],
    photo: existing?.photo,
    relations: existing ? contactRelations(existing) : [] as ContactRelation[],
    day: existing?.birthday?.slice(3) ?? '',
    month: existing?.birthday?.slice(0, 2) ?? '',
    year: existing?.birthYear?.toString() ?? '',
    followUp: Boolean(existing?.nextFollowUpDate),
    nextDate: existing?.nextFollowUpDate || shiftIsoDate(TODAY_ISO, 7),
    interval: String(existing?.followUpDays ?? 7),
    googleContactResourceName: existing?.googleContactResourceName,
    syncToGoogleContacts: existing?.syncToGoogleContacts ?? true,
  };
}

export type ContactDraft = ReturnType<typeof contactDraft>;

export function finishContact(draft: ContactDraft, existing?: PersonItem): ContactDetails | string {
  if (!draft.name.trim()) return 'اكتب اسم الشخص.';
  const birthday = parsePersonBirthday(draft.day, draft.month, draft.year);
  if (!birthday) return 'راجع اليوم والشهر وسنة الميلاد.';
  const days = wholeNumber(draft.interval, 1, 365);
  if (draft.followUp && (!days || !draft.nextDate)) return 'اختَر موعد المتابعة وعدد الأيام بين المتابعات.';
  const phones = dedupePhones(draft.phones);
  const emails = dedupeEmails(draft.emails);
  const phone = phones[0]?.value;
  const email = emails[0]?.value;
  return {
    name: draft.name.trim(),
    phone,
    phones: phones.length ? phones : undefined,
    email,
    emails: emails.length ? emails : undefined,
    phoneOrEmail: phone ?? email,
    photo: draft.photo,
    relation: draft.relations[0] === 'زميل عمل' ? 'عمل'
      : draft.relations.find(value => value === 'عائلة' || value === 'صديق مقرب' || value === 'مرشد')
        ?? (draft.relations.includes('قريب') ? 'عائلة' : draft.relations.includes('صديق') ? 'صديق مقرب' : 'غير مصنّف'),
    relations: draft.relations,
    color: existing?.color ?? '#0EA5E9',
    lastContactDate: existing?.lastContactDate ?? '',
    nextFollowUpDate: draft.followUp ? draft.nextDate : '',
    followUpDays: draft.followUp ? days : undefined,
    birthday: birthday.birthday,
    birthYear: birthday.birthYear,
    birthdayZone: birthday.birthday ? existing?.birthdayZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
    birthdayTracked: Boolean(birthday.birthday || existing?.birthday || existing?.birthdayTracked) || undefined,
    googleContactResourceName: draft.googleContactResourceName || undefined,
    googleContactSyncedAt: draft.googleContactResourceName === existing?.googleContactResourceName ? existing?.googleContactSyncedAt : undefined,
    syncToGoogleContacts: draft.syncToGoogleContacts,
  };
}

export function findExistingContact(people: PersonItem[], details: Pick<ContactDetails, 'name' | 'phone' | 'phones'>) {
  const wantedPhones = new Set(
    contactPhones({ phone: details.phone, phones: details.phones })
      .map(entry => normalizePhoneKey(entry.value))
      .filter(key => key.length >= 5),
  );
  if (!wantedPhones.size) return;
  const targetName = normalizeNameKey(details.name);
  const matches = people.filter(person =>
    normalizeNameKey(person.name) === targetName &&
    contactPhones(person).some(entry => wantedPhones.has(normalizePhoneKey(entry.value))),
  );
  return matches.length === 1 ? matches[0] : undefined;
}
