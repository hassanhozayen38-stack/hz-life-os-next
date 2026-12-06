import assert from 'node:assert/strict';
import test from 'node:test';
import type { PersonItem } from '../types/lifeos';
import { contactDraft, contactEmails, contactPhones, finishContact, isFollowUpDue } from '../utils/contacts';
import {
  autoLinkPeopleWithGoogleContacts,
  googleContactToDetails,
  matchLegacyDebtsToGoogleContacts,
  matchPersonToGoogleContact,
  type GoogleContactEntry,
} from './googleContactsMatch';

const makePerson = (overrides: Partial<PersonItem> = {}): PersonItem => ({
  id: 'per-1',
  name: 'نبيل',
  relation: 'صديق مقرب',
  relations: ['صديق'],
  color: '#0EA5E9',
  lastContactDate: '',
  nextFollowUpDate: '',
  logs: [],
  ...overrides,
});

test('isFollowUpDue returns false when nextFollowUpDate is empty and true only for configured due dates', () => {
  assert.equal(isFollowUpDue(makePerson({ nextFollowUpDate: '' }), '2026-12-06'), false);
  assert.equal(isFollowUpDue(makePerson({ nextFollowUpDate: '2026-12-07' }), '2026-12-06'), false);
  assert.equal(isFollowUpDue(makePerson({ nextFollowUpDate: '2026-12-06' }), '2026-12-06'), true);
  assert.equal(isFollowUpDue(makePerson({ nextFollowUpDate: '2026-12-01' }), '2026-12-06'), true);
});

test('contactDraft and finishContact preserve multiple phones, multiple emails, and Google Contact link', () => {
  const draft = contactDraft();
  draft.name = 'أحمد علي';
  draft.phones = [
    { value: '+20 101 234 5678', label: 'جوال' },
    { value: '01012345678', label: 'عمل' }, // duplicate Egyptian format -> deduped
    { value: '01298765432', label: 'عمل' },
  ];
  draft.emails = [
    { value: 'ahmed@personal.test', label: 'شخصي' },
    { value: 'ahmed@work.test', label: 'عمل' },
  ];
  draft.googleContactResourceName = 'people/c123';
  const result = finishContact(draft);
  assert.equal(typeof result, 'object');
  if (typeof result === 'string') return;
  assert.equal(result.nextFollowUpDate, '');
  assert.equal(result.phone, '+20 101 234 5678');
  assert.equal(result.phones?.length, 2);
  assert.equal(result.email, 'ahmed@personal.test');
  assert.equal(result.emails?.length, 2);
  assert.equal(result.googleContactResourceName, 'people/c123');
});

test('autoLinkPeopleWithGoogleContacts matches existing people by normalized phone, email, or Arabic name and merges extra details', () => {
  const googleContacts: GoogleContactEntry[] = [
    {
      resourceName: 'people/c-nabil',
      name: 'Nabil Work',
      phones: [
        { value: '+201012345678', label: 'جوال' },
        { value: '0223344556', label: 'عمل' },
      ],
      emails: [{ value: 'nabil@example.com', label: 'عمل' }],
      birthday: '05-14',
      birthYear: 1994,
    },
    {
      resourceName: 'people/c-sara',
      name: 'ساره محمود',
      phones: [{ value: '01199887766', label: 'جوال' }],
      emails: [{ value: 'sara@example.com', label: 'شخصي' }],
    },
    {
      resourceName: 'people/c-dup-1',
      name: 'محمد',
      phones: [{ value: '01000000001', label: 'جوال' }],
      emails: [],
    },
    {
      resourceName: 'people/c-dup-2',
      name: 'محمد',
      phones: [{ value: '01000000002', label: 'جوال' }],
      emails: [],
    },
  ];

  const people: PersonItem[] = [
    makePerson({ id: 'p-nabil', name: 'نبيل', phone: '٠١٠١٢٣٤٥٦٧٨', nextFollowUpDate: '' }),
    makePerson({ id: 'p-sara', name: 'سارة محمود', nextFollowUpDate: '' }),
    makePerson({ id: 'p-ambiguous', name: 'محمد', nextFollowUpDate: '' }),
  ];

  assert.equal(matchPersonToGoogleContact(people[0], googleContacts)?.reason, 'phone');
  assert.equal(matchPersonToGoogleContact(people[1], googleContacts)?.reason, 'name');
  assert.equal(matchPersonToGoogleContact(people[2], googleContacts), undefined);

  const { updates, newlyLinked } = autoLinkPeopleWithGoogleContacts(people, googleContacts, '2026-12-06T20:00:00Z');
  assert.equal(newlyLinked, 2);
  assert.equal(updates.length, 2);

  const nabil = updates.find(item => item.id === 'p-nabil')!;
  assert.equal(nabil.googleContactResourceName, 'people/c-nabil');
  assert.equal(contactPhones(nabil).length, 2);
  assert.deepEqual(contactEmails(nabil).map(e => e.value), ['nabil@example.com']);
  assert.equal(nabil.birthday, '05-14');
  assert.equal(nabil.nextFollowUpDate, '');

  const imported = googleContactToDetails(googleContacts[0]);
  assert.equal(imported.nextFollowUpDate, '');
  assert.equal(imported.googleContactResourceName, 'people/c-nabil');
  assert.equal(imported.phones?.length, 2);

  const legacyDebtMatches = matchLegacyDebtsToGoogleContacts(
    [{ id: 'debt-legacy-1', person: 'سارة محمود' }],
    [],
    [makePerson({ id: 'p-other', name: 'شخص آخر', googleContactResourceName: 'people/c-nabil' })],
    googleContacts,
  );
  assert.equal(legacyDebtMatches.length, 1);
  assert.equal(legacyDebtMatches[0].debtId, 'debt-legacy-1');
  assert.equal(legacyDebtMatches[0].contact.resourceName, 'people/c-sara');
});
