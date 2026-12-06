import { contactEmails, contactPhone, contactPhones, contactRelations, dedupeEmails, dedupePhones, findExistingContact, type ContactDetails } from '../utils/contacts';
import type { DebtInstallment, DebtItem, DebtProfile, PersonItem, TransactionItem } from '../types/lifeos';
import type { MarkdownVault } from './vault';

export const maxDebtInstallments = 120;
export const debtProfilePrefix = 'debt-profile-';
export const moneyCents = (amount: number) => Number.isFinite(amount) ? Math.round(amount * 100) : 0;
export const debtTransactionType = (direction: DebtItem['direction']) => direction === 'owed_to_me' ? 'income' : 'expense';

export function isDebtDate(date: string) {
  const value = new Date(date + 'T12:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === date;
}

const totalOf = (rows: DebtInstallment[]) => rows.reduce((sum, item) => sum + item.amountCents, 0);

export function monthlyDebtDates(first: string, count: number) {
  if (!isDebtDate(first)) return [];
  const start = new Date(first + 'T12:00:00Z');
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(1);
    date.setUTCMonth(start.getUTCMonth() + index);
    const last = new Date(date);
    last.setUTCMonth(date.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(start.getUTCDate(), last.getUTCDate()));
    return date.toISOString().slice(0, 10);
  });
}

export function splitDebtCents(amountCents: number, dates: string[]): DebtInstallment[] {
  if (amountCents <= 0 || !dates.length) return [];
  const count = Math.min(amountCents, dates.length);
  return dates.slice(0, count).map((dueDate, index) => ({
    dueDate, amountCents: Math.floor(amountCents / count) + Number(index < amountCents % count),
  }));
}

export function validateDebtSchedule(remainingCents: number, installments: DebtInstallment[]) {
  if (installments.length > maxDebtInstallments || installments.some((item, index) => !isDebtDate(item.dueDate) ||
      !Number.isSafeInteger(item.amountCents) || item.amountCents <= 0 || index > 0 && installments[index - 1].dueDate >= item.dueDate)) {
    return 'اختَر مواعيد أقساط مرتبة ومبالغ صحيحة أكبر من صفر.';
  }
  if (remainingCents !== totalOf(installments)) return 'مجموع الأقساط لازم يساوي المبلغ المتبقي بالضبط.';
}

function legacyPlan(debt: DebtItem, remaining: number): DebtInstallment[] {
  if (!remaining) return [];
  const amount = moneyCents(debt.installmentAmount ?? 0) || remaining;
  const count = Math.min(maxDebtInstallments, Math.ceil(remaining / amount));
  const dates = monthlyDebtDates(debt.nextDueDate, count);
  return (dates.length ? dates : [debt.nextDueDate]).map((dueDate, index, list) => ({
    dueDate, amountCents: index === list.length - 1 ? remaining - amount * index : amount,
  }));
}

function applyPayment(rows: DebtInstallment[], cents: number, spread = false): DebtInstallment[] {
  if (!rows.length || cents <= 0) return rows;
  if (spread && cents > rows[0].amountCents && rows.length > 1) {
    return splitDebtCents(totalOf(rows) - cents, rows.slice(1).map(row => row.dueDate));
  }
  const pending: DebtInstallment[] = [];
  for (const row of rows) {
    const amountCents = row.amountCents - cents;
    if (amountCents > 0) pending.push(cents ? { ...row, amountCents } : row);
    cents = Math.max(0, -amountCents);
  }
  return pending;
}

export function debtBalance(debt: DebtItem, transactions: TransactionItem[]) {
  const principal = moneyCents(debt.totalAmount);
  const opening = moneyCents(debt.paidAmount);
  const payments = transactions.filter(tx => !tx.deletedAt && tx.debtId === debt.id && tx.type === debtTransactionType(debt.direction))
    .sort((a, b) => (a.createdAt ?? a.date + 'T' + a.time).localeCompare(b.createdAt ?? b.date + 'T' + b.time) || a.id.localeCompare(b.id));
  const paidCents = opening + payments.reduce((sum, tx) => sum + moneyCents(tx.amount), 0);
  const remainingCents = Math.max(0, principal - paidCents);
  if (!remainingCents) return { paidCents, remainingCents, overpaidCents: Math.max(0, paidCents - principal), installments: [] as DebtInstallment[], payments };

  let installments: DebtInstallment[];
  if (Array.isArray(debt.paymentPlan)) {
    const included = new Set(debt.planPaymentIds);
    const anchorPaid = opening + payments.filter(tx => included.has(tx.id)).reduce((sum, tx) => sum + moneyCents(tx.amount), 0);
    const balanceAtAnchor = Math.max(0, principal - anchorPaid);
    installments = debt.paymentPlan;
    const correction = balanceAtAnchor - totalOf(installments);
    if (correction > 0) {
      const [first, ...rest] = installments;
      installments = first ? [{ ...first, amountCents: first.amountCents + correction }, ...rest]
        : [{ dueDate: debt.nextDueDate, amountCents: correction }];
    }
    if (correction < 0) installments = applyPayment(installments, -correction);
    for (const tx of payments) {
      if (!included.has(tx.id)) installments = applyPayment(installments, moneyCents(tx.amount), tx.debtSpread);
    }
  } else {
    installments = legacyPlan(debt, Math.max(0, principal - opening));
    for (const tx of payments) installments = applyPayment(installments, moneyCents(tx.amount), tx.debtSpread);
  }
  return { paidCents, remainingCents, overpaidCents: 0, installments, payments };
}

export function summarizeDebtPlans(plans: DebtItem[], transactions: TransactionItem[]) {
  const byDate = new Map<string, number>();
  let remainingCents = 0;
  for (const plan of plans) {
    const balance = debtBalance(plan, transactions);
    remainingCents += balance.remainingCents;
    for (const row of balance.installments) {
      byDate.set(row.dueDate, (byDate.get(row.dueDate) ?? 0) + row.amountCents);
    }
  }
  const installments = [...byDate].sort(([a], [b]) => a.localeCompare(b))
    .map(([dueDate, amountCents]) => ({ dueDate, amountCents }));
  return { remainingCents, installments };
}

export type DebtBalance = ReturnType<typeof debtBalance>;

export function debtPaymentError(tx: Pick<TransactionItem, 'debtId' | 'amount' | 'type' | 'currency'>, debt: DebtItem | undefined,
  transactions: TransactionItem[], editing?: TransactionItem, allowOverpayment = false) {
  if (!tx.debtId) return;
  if (!debt) return 'خطة السداد دي غير متاحة. اختَر خطة تانية.';
  if (tx.type !== debtTransactionType(debt.direction)) return 'نوع المعاملة لا يطابق اتجاه الدين.';
  if (debt.currency && tx.currency !== debt.currency) return 'اختَر محفظة بنفس عملة خطة السداد.';
  const cents = moneyCents(tx.amount);
  if (!Number.isSafeInteger(cents) || cents <= 0) return 'اكتب مبلغ دفعة صحيح حتى خانتين للقروش.';
  const remaining = debtBalance(debt, transactions.filter(row => row.id !== editing?.id)).remainingCents;
  const oldAmount = editing && !editing.deletedAt && editing.debtId === debt.id ? moneyCents(editing.amount) : 0;
  if (!allowOverpayment && cents > Math.max(remaining, oldAmount)) {
    return 'المبلغ أكبر من المتبقي في خطة السداد.';
  }
}

export type DebtProfilePreference = { id: string; value: Omit<DebtProfile, 'id'> };
export function debtProfilesFrom(rows: DebtProfilePreference[], people: PersonItem[] = []): DebtProfile[] {
  return rows.filter(row => row.id.startsWith(debtProfilePrefix) && typeof row.value?.name === 'string')
    .map(row => {
      const profile = { ...row.value, id: row.id };
      const linked = people.find(person => person.id === profile.personId);
      if (!linked) return profile;
      return { ...profile, name: linked.name, phone: contactPhone(linked) || undefined };
    });
}

export type DebtContactInput = { profileId?: string; personId?: string; details: ContactDetails };
export type DebtTerms = Omit<DebtItem, 'id' | 'person' | 'profileId'>;

export function saveDebtContact(vault: MarkdownVault, identity: DebtContactInput, plan?: DebtTerms & { id: string }, linkDebtId?: string) {
  const people = vault.active<PersonItem>('people');
  const profiles = debtProfilesFrom(vault.read('preferences', []));
  const selected = people.find(person => person.id === identity.personId);
  const match = selected ?? findExistingContact(people, identity.details);
  const details = identity.details;
  const person: PersonItem = match ? { ...match, ...details } : { ...details, id: 'per-' + crypto.randomUUID(), logs: [] };
  if (match && !selected) {
    // A matching name and number can reuse an existing contact without wiping fields omitted in a new form.
    const relations = [...new Set([...contactRelations(match), ...(details.relations ?? [])])];
    const mergedPhones = dedupePhones([...contactPhones(match), ...contactPhones(details)]);
    const mergedEmails = dedupeEmails([...contactEmails(match), ...contactEmails(details)]);
    Object.assign(person, { color: match.color, lastContactDate: match.lastContactDate,
      nextFollowUpDate: match.nextFollowUpDate, followUpDays: match.followUpDays,
      relations, relation: details.relations?.length ? details.relation : match.relation,
      phone: mergedPhones[0]?.value, phones: mergedPhones.length ? mergedPhones : undefined,
      email: mergedEmails[0]?.value, emails: mergedEmails.length ? mergedEmails : undefined,
      phoneOrEmail: mergedPhones[0]?.value ?? mergedEmails[0]?.value,
      photo: details.photo ?? match.photo,
      googleContactResourceName: details.googleContactResourceName ?? match.googleContactResourceName,
      googleContactSyncedAt: details.googleContactSyncedAt ?? match.googleContactSyncedAt });
    if (!details.birthday) {
      person.birthday = match.birthday;
      person.birthYear = match.birthYear;
      person.birthdayZone = match.birthdayZone;
      person.birthdayTracked = match.birthdayTracked;
    }
  }

  const preferred = profiles.find(profile => profile.id === identity.profileId);
  // Reassigning an individual plan must not change the contact on other debts linked to an active profile.
  const reusable = preferred && (preferred.personId === person.id || !people.some(row => row.id === preferred.personId)) ? preferred : undefined;
  const profileId = reusable?.id ?? profiles.find(profile => profile.personId === person.id)?.id ?? debtProfilePrefix + crypto.randomUUID();
  const profile: DebtProfile = { id: profileId, personId: person.id, name: person.name, phone: contactPhone(person) || undefined };
  const item: DebtItem | undefined = plan ? { ...plan, person: person.name, profileId } : undefined;
  saveDebtPlan(vault, item, profile, person, linkDebtId);
  return item;
}

export function saveAdditionalDebtPlan(vault: MarkdownVault, sourceId: string, value: DebtTerms & { id: string }, identity?: DebtContactInput) {
  const source = vault.active<DebtItem>('debts').find(row => row.id === sourceId);
  if (!source) return;
  const terms = { ...value, direction: source.direction, currency: source.currency ?? 'ج.م' };
  const profile = debtProfilesFrom(vault.read('preferences', [])).find(row => row.id === source.profileId);
  if (!profile) return identity && saveDebtContact(vault, identity, terms, sourceId);
  const item: DebtItem = { ...terms, person: profile.name, profileId: profile.id };
  saveDebtPlan(vault, item);
  return item;
}

export function saveDebtPlan(vault: MarkdownVault, item?: DebtItem, profile?: DebtProfile, person?: PersonItem, linkDebtId?: string) {
  const affected = new Set(person ? debtProfilesFrom(vault.read('preferences', []))
    .filter(row => row.personId === person.id).map(row => row.id) : []);
  if (profile) affected.add(profile.id);
  const name = person?.name ?? profile?.name;
  vault.batch(editor => {
    if (person) editor.update<PersonItem>('people', rows => rows.some(row => row.id === person.id)
      ? rows.map(row => row.id === person.id ? person : row) : [person, ...rows], []);
    if (affected.size) {
      editor.update<DebtProfilePreference>('preferences', rows => {
        const records = rows.filter(row => row.id !== profile?.id).map(row =>
          person && affected.has(row.id) ? { ...row, value: { ...row.value, name: person.name, phone: contactPhone(person) || undefined } } : row);
        if (!profile) return records;
        const { id, ...value } = profile;
        return [...records, { id, value }];
      }, []);
    }
    if (item || affected.size) editor.update<DebtItem>('debts', rows => {
      const next = rows.map(row => {
        if (item && row.id === item.id) return { ...row, ...item };
        if (profile && row.id === linkDebtId) return { ...row, profileId: profile.id, person: profile.name };
        if (name && row.profileId && affected.has(row.profileId) && row.person !== name) return { ...row, person: name };
        return row;
      });
      return item && !rows.some(row => row.id === item.id) ? [...next, item] : next;
    }, []);
  });
}
