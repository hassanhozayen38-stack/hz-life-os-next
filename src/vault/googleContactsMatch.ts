import type { ContactEmail, ContactPhone, PersonItem } from '../types/lifeos';
import {
  contactEmails,
  contactPhones,
  dedupeEmails,
  dedupePhones,
  normalizeEmailKey,
  normalizeNameKey,
  normalizePhoneKey,
  type ContactDetails,
} from '../utils/contacts';

export interface GoogleContactEntry {
  resourceName: string;
  etag?: string;
  name: string;
  phones: ContactPhone[];
  emails: ContactEmail[];
  birthday?: string;
  birthYear?: number;
}

export interface ContactMatchResult {
  contact: GoogleContactEntry;
  reason: 'phone' | 'email' | 'name';
}

export function matchPersonToGoogleContact(
  person: Pick<PersonItem, 'name' | 'phone' | 'phones' | 'email' | 'emails' | 'phoneOrEmail'>,
  contacts: readonly GoogleContactEntry[],
  usedResources: ReadonlySet<string> = new Set(),
): ContactMatchResult | undefined {
  const candidates = contacts.filter(contact => !usedResources.has(contact.resourceName));
  if (!candidates.length) return undefined;

  const personPhoneKeys = new Set(
    contactPhones(person).map(entry => normalizePhoneKey(entry.value)).filter(key => key.length >= 7),
  );
  if (personPhoneKeys.size) {
    const phoneMatches = candidates.filter(contact =>
      contact.phones.some(entry => {
        const key = normalizePhoneKey(entry.value);
        return key.length >= 7 && personPhoneKeys.has(key);
      }),
    );
    if (phoneMatches.length === 1) return { contact: phoneMatches[0], reason: 'phone' };
  }

  const personEmailKeys = new Set(
    contactEmails(person).map(entry => normalizeEmailKey(entry.value)).filter(Boolean),
  );
  if (personEmailKeys.size) {
    const emailMatches = candidates.filter(contact =>
      contact.emails.some(entry => personEmailKeys.has(normalizeEmailKey(entry.value))),
    );
    if (emailMatches.length === 1) return { contact: emailMatches[0], reason: 'email' };
  }

  const targetName = normalizeNameKey(person.name);
  if (targetName.length >= 2) {
    const nameMatches = candidates.filter(contact => normalizeNameKey(contact.name) === targetName);
    if (nameMatches.length === 1) return { contact: nameMatches[0], reason: 'name' };
  }

  return undefined;
}

export function mergeGoogleContactIntoPerson(
  person: PersonItem,
  gc: GoogleContactEntry,
  nowIso = new Date().toISOString(),
): { person: PersonItem; changed: boolean } {
  const currentPhones = contactPhones(person);
  const mergedPhones = dedupePhones([...currentPhones, ...gc.phones]);
  const currentEmails = contactEmails(person);
  const mergedEmails = dedupeEmails([...currentEmails, ...gc.emails]);
  const primaryPhone = mergedPhones[0]?.value;
  const primaryEmail = mergedEmails[0]?.value;
  const birthday = person.birthday || gc.birthday;
  const birthYear = person.birthday ? person.birthYear : (gc.birthYear ?? person.birthYear);
  const birthdayZone = birthday
    ? person.birthdayZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    : person.birthdayZone;

  const changed =
    person.googleContactResourceName !== gc.resourceName ||
    JSON.stringify(person.phones ?? []) !== JSON.stringify(mergedPhones) ||
    JSON.stringify(person.emails ?? []) !== JSON.stringify(mergedEmails) ||
    person.phone !== primaryPhone ||
    person.email !== primaryEmail ||
    person.birthday !== birthday ||
    person.birthYear !== birthYear;

  if (!changed) return { person, changed: false };
  return {
    changed: true,
    person: {
      ...person,
      phone: primaryPhone,
      phones: mergedPhones.length ? mergedPhones : undefined,
      email: primaryEmail,
      emails: mergedEmails.length ? mergedEmails : undefined,
      phoneOrEmail: primaryPhone ?? primaryEmail,
      birthday,
      birthYear,
      birthdayZone,
      birthdayTracked: Boolean(birthday || person.birthdayTracked) || undefined,
      googleContactResourceName: gc.resourceName,
      googleContactSyncedAt: nowIso,
      syncToGoogleContacts: person.syncToGoogleContacts ?? true,
    },
  };
}

export function autoLinkPeopleWithGoogleContacts(
  people: readonly PersonItem[],
  contacts: readonly GoogleContactEntry[],
  nowIso = new Date().toISOString(),
): { updates: PersonItem[]; newlyLinked: number; refreshed: number } {
  const byResource = new Map(contacts.map(contact => [contact.resourceName, contact]));
  const usedResources = new Set(
    people.map(person => person.googleContactResourceName).filter((value): value is string => Boolean(value)),
  );
  const updates: PersonItem[] = [];
  let newlyLinked = 0;
  let refreshed = 0;

  for (const person of people) {
    if (person.googleContactResourceName) {
      const linked = byResource.get(person.googleContactResourceName);
      if (!linked) continue;
      const merged = mergeGoogleContactIntoPerson(person, linked, nowIso);
      if (merged.changed) {
        updates.push(merged.person);
        refreshed += 1;
      }
      continue;
    }
    const match = matchPersonToGoogleContact(person, contacts, usedResources);
    if (!match) continue;
    usedResources.add(match.contact.resourceName);
    const merged = mergeGoogleContactIntoPerson(person, match.contact, nowIso);
    if (merged.changed) {
      updates.push(merged.person);
      newlyLinked += 1;
    }
  }
  return { updates, newlyLinked, refreshed };
}

export function googleContactToDetails(gc: GoogleContactEntry): ContactDetails {
  const phones = dedupePhones(gc.phones);
  const emails = dedupeEmails(gc.emails);
  const phone = phones[0]?.value;
  const email = emails[0]?.value;
  return {
    name: gc.name.trim() || phone || email || 'جهة اتصال',
    phone,
    phones: phones.length ? phones : undefined,
    email,
    emails: emails.length ? emails : undefined,
    phoneOrEmail: phone ?? email,
    relation: 'غير مصنّف',
    relations: [],
    color: '#0EA5E9',
    lastContactDate: '',
    nextFollowUpDate: '',
    birthday: gc.birthday,
    birthYear: gc.birthYear,
    birthdayZone: gc.birthday ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
    birthdayTracked: Boolean(gc.birthday) || undefined,
    googleContactResourceName: gc.resourceName,
    googleContactSyncedAt: new Date().toISOString(),
    syncToGoogleContacts: true,
  };
}

export function matchLegacyDebtsToGoogleContacts(
  debts: readonly { id: string; person: string; profileId?: string }[],
  debtProfiles: readonly { id: string; personId?: string; name: string; phone?: string }[],
  people: readonly PersonItem[],
  contacts: readonly GoogleContactEntry[],
): Array<{ debtId: string; profileId?: string; contact: GoogleContactEntry }> {
  const peopleIds = new Set(people.map(person => person.id));
  const usedResources = new Set(
    people.map(person => person.googleContactResourceName).filter((value): value is string => Boolean(value)),
  );
  const byProfile = new Map(debtProfiles.map(profile => [profile.id, profile]));
  const matches: Array<{ debtId: string; profileId?: string; contact: GoogleContactEntry }> = [];
  for (const debt of debts) {
    const profile = debt.profileId ? byProfile.get(debt.profileId) : undefined;
    if (profile?.personId && peopleIds.has(profile.personId)) continue;
    const probe = { name: profile?.name ?? debt.person, phone: profile?.phone };
    const found = matchPersonToGoogleContact(probe, contacts, usedResources);
    if (!found) continue;
    usedResources.add(found.contact.resourceName);
    matches.push({ debtId: debt.id, profileId: profile?.id, contact: found.contact });
  }
  return matches;
}
