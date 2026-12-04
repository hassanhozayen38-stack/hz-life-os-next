import type { ContactRelation, PersonItem } from '../types/lifeos';
import { parsePersonBirthday } from './birthdays';
import { shiftIsoDate, TODAY_ISO } from './lifeOsLogic';
import { arabicDigits, wholeNumber } from './taskReminders';

export const contactCategories = ['زميل عمل', 'قريب', 'صديق', 'عميل', 'عائلة', 'صديق مقرب', 'مرشد'] as const satisfies readonly ContactRelation[];
export type ContactDetails = Omit<PersonItem, 'id' | 'logs' | 'linkedProjectId' | 'linkedTaskId'>;

export function contactRelations(person: Pick<PersonItem, 'relation' | 'relations'>): ContactRelation[] {
  const saved = Array.isArray(person.relations) ? person.relations
    : person.relation === 'غير مصنّف' || !person.relation ? [] : [person.relation];
  const normalized = new Set(saved.map(value => value === 'عمل' ? 'زميل عمل' : value));
  return contactCategories.filter(value => normalized.has(value));
}

export const contactPhone = (person: { phone?: string; phoneOrEmail?: string }) =>
  person.phone ?? (person.phoneOrEmail?.includes('@') ? '' : person.phoneOrEmail) ?? '';
export const contactEmail = (person: Pick<PersonItem, 'email' | 'phoneOrEmail'>) =>
  person.email ?? (person.phoneOrEmail?.includes('@') ? person.phoneOrEmail : '') ?? '';

export function contactDraft(existing?: PersonItem, fallback?: { name?: string; phone?: string }) {
  return {
    name: existing?.name ?? fallback?.name ?? '',
    phone: existing ? contactPhone(existing) : fallback?.phone ?? '',
    email: existing ? contactEmail(existing) : '',
    photo: existing?.photo,
    relations: existing ? contactRelations(existing) : [] as ContactRelation[],
    day: existing?.birthday?.slice(3) ?? '',
    month: existing?.birthday?.slice(0, 2) ?? '',
    year: existing?.birthYear?.toString() ?? '',
    followUp: Boolean(existing?.nextFollowUpDate),
    nextDate: existing?.nextFollowUpDate || shiftIsoDate(TODAY_ISO, 7),
    interval: String(existing?.followUpDays ?? 7),
  };
}

export type ContactDraft = ReturnType<typeof contactDraft>;

export function finishContact(draft: ContactDraft, existing?: PersonItem): ContactDetails | string {
  if (!draft.name.trim()) return 'اكتب اسم الشخص.';
  const birthday = parsePersonBirthday(draft.day, draft.month, draft.year);
  if (!birthday) return 'راجع اليوم والشهر وسنة الميلاد.';
  const days = wholeNumber(draft.interval, 1, 365);
  if (draft.followUp && (!days || !draft.nextDate)) return 'اختَر موعد المتابعة وعدد الأيام بين المتابعات.';
  const phone = draft.phone.trim() || undefined;
  const email = draft.email.trim() || undefined;
  return {
    name: draft.name.trim(), phone, email, phoneOrEmail: phone ?? email, photo: draft.photo,
    relation: draft.relations[0] === 'زميل عمل' ? 'عمل'
      : draft.relations.find(value => value === 'عائلة' || value === 'صديق مقرب' || value === 'مرشد')
        ?? (draft.relations.includes('قريب') ? 'عائلة' : draft.relations.includes('صديق') ? 'صديق مقرب' : 'غير مصنّف'),
    relations: draft.relations,
    color: existing?.color ?? '#0EA5E9', lastContactDate: existing?.lastContactDate ?? '',
    nextFollowUpDate: draft.followUp ? draft.nextDate : '', followUpDays: draft.followUp ? days : undefined,
    birthday: birthday.birthday, birthYear: birthday.birthYear,
    birthdayZone: birthday.birthday ? existing?.birthdayZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
    birthdayTracked: Boolean(birthday.birthday || existing?.birthday || existing?.birthdayTracked) || undefined,
  };
}

const matchName = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
const matchPhone = (phone: string) => arabicDigits(phone).replace(/[^0-9]/g, '').replace(/^00/, '');

export function findExistingContact(people: PersonItem[], details: Pick<ContactDetails, 'name' | 'phone'>) {
  const phone = matchPhone(details.phone ?? '');
  if (phone.length < 5) return;
  const matches = people.filter(person => matchName(person.name) === matchName(details.name) && matchPhone(contactPhone(person)) === phone);
  return matches.length === 1 ? matches[0] : undefined;
}
