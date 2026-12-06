import assert from 'node:assert/strict';
import test from 'node:test';
import type { DebtItem, PersonItem, TransactionItem, WalletItem } from '../types/lifeos';
import { birthdayOnOrAfter, parsePersonBirthday } from '../utils/birthdays';
import { debtBalance, debtPaymentError, debtProfilesFrom, monthlyDebtDates, saveDebtPlan, splitDebtCents, validateDebtSchedule } from './debtPlans';
import { applyWidgetAction, financeWidgetData, walletBalances } from './widgetActions';
import { saveTransactionRecord } from './financeRecords';
import { buildReminders } from './summaries';
import { MarkdownVault } from './vault';

const start = '2027-01-31';
const monthly = monthlyDebtDates(start, 6);
const principal: DebtItem = {
  id: 'debt-a', title: 'Custom schedule', person: 'Test Person', direction: 'owed_to_me', currency: 'ج.م',
  totalAmount: 2900, paidAmount: 0, nextDueDate: start, walletId: 'cash',
  paymentPlan: monthly.map((dueDate, index) => ({ dueDate, amountCents: index === 5 ? 40_000 : 50_000 })),
  planPaymentIds: [], reminderTime: '10:00',
};
const row = (amount: number, rest: Partial<TransactionItem> = {}): TransactionItem => ({
  id: 'p1', debtId: principal.id, type: 'income', amount, walletId: 'cash', currency: 'ج.م',
  category: 'استلام ديون و أقساط', date: '2027-01-01', time: '10:00', note: '', ...rest,
});

test('monthly plans follow the original day and equal installments preserve each piastre', () => {
  assert.deepEqual(monthly, ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
  assert.deepEqual(splitDebtCents(1001, monthly.slice(0, 3)).map(item => item.amountCents), [334, 334, 333]);
  assert.equal(validateDebtSchedule(290_000, principal.paymentPlan!), undefined);
  assert.match(validateDebtSchedule(289_999, principal.paymentPlan!)!, /مجموع/);
  assert.match(validateDebtSchedule(290_000, [...principal.paymentPlan!].reverse())!, /مرتبة/);
});

test('lump sum, a partial installment and an extra payment retain the correct number of dates', () => {
  const small = debtBalance(principal, [row(100.05)]);
  assert.equal(small.installments[0].amountCents, 39_995);
  assert.equal(small.remainingCents, 279_995);
  const large = debtBalance(principal, [row(1700, { debtSpread: true })]);
  assert.deepEqual(large.installments.map(item => item.amountCents), [24_000, 24_000, 24_000, 24_000, 24_000]);
  assert.deepEqual(large.installments.map(item => item.dueDate), monthly.slice(1));
  assert.deepEqual(debtBalance(principal, [row(1700)]).installments.map(item => item.amountCents), [30_000, 50_000, 40_000]);
  assert.deepEqual(debtBalance(principal, [row(2900, { debtSpread: true })]).installments, []);
  assert.equal(debtBalance(principal, [row(2901)]).overpaidCents, 100);
});

test('manual changes after a payment retain history and editing, deleting, and restoring the payment rebalances', () => {
  const original = row(500);
  const settled: DebtItem = { ...principal, planPaymentIds: [original.id], paymentPlan: [
    { dueDate: '2027-03-01', amountCents: 150_000 }, { dueDate: '2027-04-01', amountCents: 90_000 },
  ] };
  assert.equal(debtBalance(settled, [original]).installments[0].amountCents, 150_000);
  assert.equal(debtBalance(settled, [row(600)]).installments[0].amountCents, 140_000);
  assert.equal(debtBalance(settled, [{ ...original, deletedAt: 'now' }]).installments[0].amountCents, 200_000);
  assert.deepEqual(debtBalance(settled, [original, row(100.01, { id: 'later' })]).installments.map(item => item.amountCents), [139_999, 90_000]);
  assert.equal(debtBalance(settled, [original]).remainingCents, 240_000);
});

test('the direction and wallet currency are enforced and transactions can be edited without counting themselves twice', () => {
  const outgoing = { ...principal, direction: 'i_owe' as const };
  assert.match(debtPaymentError(row(20), outgoing, [])!, /اتجاه/);
  assert.match(debtPaymentError(row(20, { currency: 'USD' }), principal, [])!, /عملة/);
  assert.equal(debtPaymentError(row(20, { type: 'expense' }), outgoing, []), undefined);
  assert.match(debtPaymentError(row(2900.01), principal, [])!, /المتبقي/);
  assert.equal(debtPaymentError(row(2900), principal, [row(2900)], row(2900)), undefined);
  assert.equal(debtBalance(outgoing, [row(500, { type: 'expense' })]).remainingCents, 240_000);
});

test('legacy debt data keeps historical paid amounts and the next monthly due date', () => {
  const legacy = { ...principal, paymentPlan: undefined, paidAmount: 1500, installmentAmount: 500 };
  const state = debtBalance(legacy, []);
  assert.equal(state.paidCents, 150_000);
  assert.deepEqual(state.installments.map(item => item.amountCents), [50_000, 50_000, 40_000]);
  assert.equal(debtBalance(legacy, [row(500)]).installments[0].dueDate, '2027-02-28');
});

test('a widget receipt or payment uses the shared ledger once and keeps contact details out of the widget snapshot', () => {
  const vault = new MarkdownVault('debt-test', false);
  const wallet: WalletItem = { id: 'cash', name: 'Cash', kind: 'cash', balance: 1000, openingBalance: 1000,
    currency: 'ج.م', includeInTotal: true, color: '#123456', iconName: 'Wallet' };
  vault.update('wallets', [wallet], []);
  const contact: PersonItem = { id: 'person-a', name: 'Linked Person', phone: '+201234567890', email: 'private@example.test',
    color: '#000000', relation: 'غير مصنّف', logs: [], lastContactDate: '', nextFollowUpDate: '' };
  saveDebtPlan(vault, { ...principal, profileId: 'debt-profile-a' },
    { id: 'debt-profile-a', name: 'Original', personId: contact.id, phone: contact.phone });
  const profiles = debtProfilesFrom(vault.read('preferences', []), [contact]);
  const choices = financeWidgetData([wallet], {}, vault.active('debts'), [], profiles).debtPlans;
  assert.equal(choices[0].person, 'Linked Person');
  assert.ok(!JSON.stringify(choices).includes(contact.phone!));
  assert.ok(!JSON.stringify(choices).includes('private@example.test'));
  const action = { uid: 'widget-debt-a', kind: 'finances' as const, item: 'cash', at: new Date('2027-01-05T12:00:00').getTime(),
    data: { debtId: principal.id, debtSpread: true, type: 'income' as const, amount: '600.10', category: 'أخرى', note: '' } };
  applyWidgetAction(vault, action);
  applyWidgetAction(vault, action);
  const receipts = vault.read<TransactionItem>('transactions', []);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].debtId, principal.id);
  assert.equal(walletBalances([wallet], receipts)[0].balance, 1600.1);
  assert.equal(debtBalance(principal, receipts).remainingCents, 229_990);
  saveTransactionRecord(vault, { ...receipts[0], deletedAt: 'now' });
  assert.equal(debtBalance(principal, vault.read('transactions', [])).remainingCents, 290_000);
  const outgoing = { ...principal, id: 'debt-b', direction: 'i_owe' as const };
  saveDebtPlan(vault, outgoing);
  applyWidgetAction(vault, { ...action, uid: 'outgoing', data: { ...action.data, debtId: outgoing.id, amount: '10.25', type: 'expense' } });
  assert.equal(walletBalances([wallet], vault.read('transactions', []))[0].balance, 989.75);
});

test('reminders reflect only the current outstanding installment and auto contact logs do not schedule a new follow-up', () => {
  const first = '2099-06-05';
  const second = '2099-07-05';
  const third = '2099-08-05';
  const conditional: DebtItem = {
    ...principal,
    paymentPlan: [
      { dueDate: first, amountCents: 100_000 },
      { dueDate: second, amountCents: 100_000 },
      { dueDate: third, amountCents: 90_000 },
    ],
  };
  const person: PersonItem = { id: 'contact', name: 'Quick contact', relation: 'غير مصنّف',
    color: '#000', lastContactDate: '', nextFollowUpDate: '', logs: [] };
  const base = { tasks: [], events: [], habits: [], people: [person], books: [], flashcards: [],
    timer: { mode: 'focus', running: false } as Parameters<typeof buildReminders>[0]['timer'] };
  const reminders = buildReminders({ ...base, debts: [conditional] });
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].at, new Date(first + 'T10:00').valueOf());
  const afterFirstPaid = buildReminders({ ...base, debts: [conditional], transactions: [row(1000)] });
  assert.equal(afterFirstPaid.length, 1);
  assert.equal(afterFirstPaid[0].at, new Date(second + 'T10:00').valueOf());
  const withPastInstallment: DebtItem = {
    ...conditional,
    paymentPlan: [
      { dueDate: '2020-01-05', amountCents: 100_000 },
      { dueDate: second, amountCents: 100_000 },
      { dueDate: third, amountCents: 90_000 },
    ],
  };
  const upcomingOnly = buildReminders({ ...base, debts: [withPastInstallment] });
  assert.equal(upcomingOnly.length, 1);
  assert.equal(upcomingOnly[0].at, new Date(second + 'T10:00').valueOf());
  const legacy: DebtItem = { ...principal, paymentPlan: undefined, nextDueDate: first, installmentAmount: 500 };
  const legacyReminders = buildReminders({ ...base, debts: [legacy] });
  assert.equal(legacyReminders.length, 1);
  assert.equal(legacyReminders[0].at, new Date(first + 'T10:00').valueOf());
  assert.deepEqual(buildReminders({ ...base, debts: [{ ...conditional, deletedAt: 'now' }] }), []);
  assert.deepEqual(buildReminders({ ...base, debts: [conditional], transactions: [row(2900)] }), []);
  assert.deepEqual(buildReminders({ ...base, debts: [{ ...conditional, reminderTime: undefined }] }), []);
  const vault = new MarkdownVault('contacts', false);
  vault.update('people', [person], []);
  applyWidgetAction(vault, { uid: 'tested', kind: 'relationships', item: person.id, at: Date.now() });
  assert.equal(vault.active<PersonItem>('people')[0].nextFollowUpDate, '');
});

test('birthdays accept Arabic numerals and validate leap days without requiring a year', () => {
  assert.deepEqual(parsePersonBirthday('٢٩', '٢', ''), { birthday: '02-29', birthYear: undefined });
  assert.equal(parsePersonBirthday('29', '2', '2001'), undefined);
  assert.equal(parsePersonBirthday('31', '4', ''), undefined);
  assert.equal(birthdayOnOrAfter('02-29', '2026-12-04'), '2028-02-29');
});
