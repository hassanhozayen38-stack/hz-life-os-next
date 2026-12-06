import assert from 'node:assert/strict';
import test from 'node:test';
import type { DebtItem, PersonItem, TransactionItem } from '../types/lifeos';
import { contactDraft, contactRelations, finishContact, type ContactDetails } from '../utils/contacts';
import { debtProfilesFrom, saveAdditionalDebtPlan, saveDebtContact, saveDebtPlan, summarizeDebtPlans, type DebtTerms } from './debtPlans';
import { MarkdownVault } from './vault';

const plan = { id: 'debt-one', title: 'A loan', direction: 'owed_to_me', totalAmount: 12, paidAmount: 0,
  nextDueDate: '2027-03-01' } satisfies DebtTerms & { id: string };
const details: ContactDetails = { name: 'Synthetic person', phone: '01000012345', phoneOrEmail: '01000012345',
  email: 'contact@example.test', photo: 'data:image/png;base64,AA==', birthday: '04-12', birthdayTracked: true,
  relation: 'عمل', relations: ['زميل عمل', 'قريب'], color: '#0ea5e9', nextFollowUpDate: '', lastContactDate: '' };

test('saving a financial plan writes the complete contact and references it in a single vault update', () => {
  const vault = new MarkdownVault('test', false);
  let writes = 0;
  vault.subscribe(() => { writes++; });
  const saved = saveDebtContact(vault, { details }, plan)!;
  const [contact] = vault.active<PersonItem>('people');
  const [financial] = debtProfilesFrom(vault.read('preferences', []));
  assert.equal(writes, 1);
  assert.equal(financial.personId, contact.id);
  assert.equal(saved.profileId, financial.id);
  assert.equal(contact.email, details.email);
  assert.equal(contact.photo, details.photo);
  assert.equal(contact.birthdayTracked, true);
  assert.deepEqual(contactRelations(contact), ['زميل عمل', 'قريب']);
});

test('a matching name and normalized phone reuse the existing record and preserve omitted fields and history', () => {
  const vault = new MarkdownVault('test', false);
  const previous: PersonItem = { ...details, id: 'person-existing', color: '#f43f5e', nextFollowUpDate: '2027-04-20',
    followUpDays: 12, birthYear: 2000, logs: [{ id: 'log-old', date: '2026-11-02', note: 'Call', channel: 'phone' }] };
  vault.seed({ people: [previous] });
  const next = finishContact({ ...contactDraft(), name: '  SYNTHETIC PERSON  ', phones: [{ value: '٠١٠٠٠٠١٢٣٤٥', label: 'جوال' }], relations: ['صديق'] });
  assert.ok(typeof next !== 'string');
  saveDebtContact(vault, { details: next }, plan);
  const contacts = vault.active<PersonItem>('people');
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].id, previous.id);
  assert.equal(contacts[0].email, previous.email);
  assert.equal(contacts[0].photo, previous.photo);
  assert.equal(contacts[0].logs[0].id, 'log-old');
  assert.equal(contacts[0].nextFollowUpDate, previous.nextFollowUpDate);
  assert.equal(contacts[0].birthYear, previous.birthYear);
  assert.deepEqual(contactRelations(contacts[0]), ['زميل عمل', 'قريب', 'صديق']);
});

test('edits in Relationships update all linked financial records and reassigning one plan keeps others linked', () => {
  const vault = new MarkdownVault('test', false);
  const first = saveDebtContact(vault, { details }, plan)!;
  const original = vault.active<PersonItem>('people')[0];
  const second = saveDebtContact(vault, { details, personId: original.id }, { ...plan, id: 'debt-two' })!;
  assert.equal(first.profileId, second.profileId);
  saveDebtPlan(vault, undefined, undefined, { ...original, name: 'New name', phone: undefined, phoneOrEmail: undefined });
  assert.deepEqual(vault.active<DebtItem>('debts').map(debt => debt.person), ['New name', 'New name']);
  assert.equal(debtProfilesFrom(vault.read('preferences', []))[0].phone, undefined);
  saveDebtContact(vault, { profileId: first.profileId, details: { ...details, name: 'Different person' } }, plan);
  const entries = vault.active<DebtItem>('debts');
  assert.equal(entries.find(debt => debt.id === second.id)?.person, 'New name');
  assert.notEqual(entries.find(debt => debt.id === first.id)?.profileId, second.profileId);
});

test('the old single category migrates to its equivalent and explicitly clearing the list stays clear', () => {
  assert.deepEqual(contactRelations({ relation: 'عمل' }), ['زميل عمل']);
  assert.deepEqual(contactRelations({ relation: 'صديق مقرب', relations: [] }), []);
});

test('adding installments to a legacy debt keeps its ledger and combines unpaid amounts by date', () => {
  const vault = new MarkdownVault('test', false);
  const { id, ...terms } = plan;
  const legacy: DebtItem = { ...terms, id, person: details.name, currency: 'ج.م', direction: 'i_owe',
    paymentPlan: [{ dueDate: '2027-03-01', amountCents: 1200 }] };
  vault.seed({ debts: [legacy] });
  const payment: TransactionItem = { id: 'txn-one', type: 'expense', debtId: id, amount: 5.25, currency: 'ج.م',
    date: '2027-02-01', time: '12:00', walletId: 'w-1', category: 'دفع ديون و أقساط', note: '' };
  const next = saveAdditionalDebtPlan(vault, id, { ...plan, id: 'debt-more', totalAmount: 8.5, reminderTime: '10:00',
    paymentPlan: [{ dueDate: '2027-03-01', amountCents: 350 }, { dueDate: '2027-04-01', amountCents: 500 }] }, { details })!;
  const [original] = vault.active<DebtItem>('debts');
  assert.deepEqual(original, { ...legacy, profileId: next.profileId });
  assert.equal(next.direction, legacy.direction);
  assert.equal(next.reminderTime, '10:00');
  assert.deepEqual(summarizeDebtPlans([original, next], [payment]), {
    remainingCents: 1525,
    installments: [{ dueDate: '2027-03-01', amountCents: 1025 }, { dueDate: '2027-04-01', amountCents: 500 }],
  });
  const third = saveAdditionalDebtPlan(vault, next.id, { ...plan, id: 'debt-third' })!;
  assert.equal(third.profileId, original.profileId);
  assert.equal(vault.active<PersonItem>('people').length, 1);
  vault.trashRecord('debts', next.id);
  assert.equal(summarizeDebtPlans(vault.active<DebtItem>('debts'), [payment]).remainingCents, 1875);
  vault.restoreRecord('debts', next.id);
  assert.equal(summarizeDebtPlans(vault.active<DebtItem>('debts'), [payment]).remainingCents, 2725);
});
