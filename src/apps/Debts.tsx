import { useState, type ReactNode } from 'react';
import { ChevronLeft, ContactRound, Link2, Plus, Wallet, X } from 'lucide-react';
import { DateField, TimeField } from '../components/DateTimePicker';
import { ContactFields, useContactForm } from '../components/ContactFields';
import { ThemedSelect } from '../components/Picker';
import { TrashRecordButton } from '../components/TrashRecordButton';
import { openNotificationGuide, taskNotificationHint } from '../components/NotificationGuide';
import { useLifeOS } from '../store/LifeOSContext';
import type { DebtItem, DebtProfile } from '../types/lifeos';
import { formatCurrency, parseTransactionAmount, todayIso } from '../utils/lifeOsLogic';
import { wholeNumber } from '../utils/taskReminders';
import { contactDraft, contactPhones, finishContact } from '../utils/contacts';
import { debtBalance, isDebtDate, maxDebtInstallments, moneyCents, monthlyDebtDates,
  splitDebtCents, summarizeDebtPlans, validateDebtSchedule, type DebtTerms } from '../vault/debtPlans';

export const financeField = 'block w-full mt-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-inset px-3 py-2';
const primary = 'rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const secondary = 'rounded-xl bg-raised px-3 py-2 text-sm';
const directions = { owed_to_me: 'فلوس ليا', i_owe: 'فلوس عليّا' } as const;
type PlanMode = 'single' | 'even' | 'manual';
type DraftRow = { dueDate?: string; amount?: string };

export function DebtBoard({ readOnly, hidden, add, pay, focused }: {
  readOnly: boolean; hidden: boolean; add: () => void; pay: (debt: DebtItem) => void; focused?: string;
}) {
  const { debts, debtProfiles, transactions, people, navigateToApp } = useLifeOS();
  const [additionalFor, setAdditionalFor] = useState<DebtItem>();
  const [editing, setEditing] = useState<DebtItem>();
  const [profileEditor, setProfileEditor] = useState<DebtProfile | 'new'>();
  return <section className="space-y-4">
    {!readOnly && <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-300/60 dark:border-slate-700 bg-surface p-3">
      <div className="flex flex-wrap gap-2">
        {debtProfiles.map(profile => <button key={profile.id} type="button" className={secondary} onClick={() => setProfileEditor(profile)}>
          <ContactRound className="me-1 inline size-4" />{profile.name}
        </button>)}
        <button type="button" className={secondary} onClick={() => setProfileEditor('new')}>إضافة ملف شخص</button>
      </div>
      <button type="button" className={primary} onClick={add}><Plus className="me-1 inline size-4" />إضافة دين</button>
    </div>}
    {!debts.length && <p className="rounded-2xl bg-surface p-5 text-sm text-slate-500">مفيش خطط ديون مسجلة.</p>}
    {(['owed_to_me', 'i_owe'] as const).map(direction => {
      const rows = debts.filter(debt => debt.direction === direction);
      if (!rows.length) return null;
      const groups = new Map<string, DebtItem[]>();
      for (const debt of rows) {
        const key = JSON.stringify([debt.profileId ?? debt.id, debt.currency ?? 'ج.م']);
        const group = groups.get(key);
        if (group) group.push(debt);
        else groups.set(key, [debt]);
      }
      return <div key={direction} className="space-y-3">
        <h2 className="text-base font-bold">{directions[direction]}</h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {[...groups].map(([key, plans]) => {
            const currency = plans[0].currency ?? 'ج.م';
            const money = (cents: number) => formatCurrency(cents / 100, hidden, currency);
            const summary = plans.length > 1 ? summarizeDebtPlans(plans, transactions) : undefined;
            return <div key={key} className={summary ? 'space-y-2 lg:col-span-2' : 'space-y-2'}>
              {summary && <section className="rounded-2xl border border-slate-300/65 dark:border-slate-700 bg-surface p-4">
                <h3 className="font-bold">{debtProfiles.find(profile => profile.id === plans[0].profileId)?.name ?? plans[0].person}</h3>
                <p className="text-sm">إجمالي المتبقي لكل الخطط <strong>{money(summary.remainingCents)}</strong></p>
                {summary.installments.length > 0 && <details className="mt-2 rounded-xl bg-subtle px-3 py-2 text-sm">
                  <summary className="cursor-pointer">جدول السداد المجمّع</summary>
                  <ul className="mt-2 space-y-1">
                    {summary.installments.map(row => <li key={row.dueDate} className="flex justify-between gap-2"><bdi>{row.dueDate}</bdi><strong>{money(row.amountCents)}</strong></li>)}
                  </ul>
                </details>}
              </section>}
              <div className={summary ? 'grid gap-3 lg:grid-cols-2' : undefined}>
                {plans.map(debt => {
                  const balance = debtBalance(debt, transactions);
                  const profile = debtProfiles.find(item => item.id === debt.profileId);
                  const contact = people.find(person => person.id === profile?.personId);
                  return <article key={debt.id} id={'debt-card-' + debt.id}
                    className={`rounded-2xl border bg-surface p-4 space-y-3 ${focused === debt.id ? 'border-sky-500' : 'border-slate-300/65 dark:border-slate-700'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-1.5 font-bold">
                          <span>{profile?.name ?? debt.person}</span>
                          {!readOnly && contact?.googleContactResourceName && (
                            <span title="مرتبط بـ Google Contacts" className="inline-flex items-center text-emerald-600 dark:text-emerald-400">
                              <Link2 className="size-3.5" />
                            </span>
                          )}
                        </h3>
                        <p className="text-sm text-slate-500">{debt.title}</p>
                        {!readOnly && (contact ? contactPhones(contact).map((item, idx) => (
                          <bdi key={item.value + idx} className="block text-xs text-slate-500">{item.value}{item.label ? ` · ${item.label}` : ''}</bdi>
                        )) : profile?.phone ? <bdi className="text-xs text-slate-500">{profile.phone}</bdi> : null)}
                      </div>
                      {!readOnly && <button type="button" className={secondary} onClick={() => setEditing(debt)}>تعديل الخطة</button>}
                    </div>
                    {contact && !readOnly && <button type="button" className="text-xs text-sky-600 dark:text-sky-400"
                      onClick={() => navigateToApp('relationships', { focusItemId: contact.id })}>فتح جهة التواصل <ChevronLeft className="inline size-3" /></button>}
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <span className="rounded-xl bg-subtle p-2">المتبقي <strong className="block">{money(balance.remainingCents)}</strong></span>
                      <span className="rounded-xl bg-subtle p-2">المدفوع <strong className="block">{money(balance.paidCents)}</strong></span>
                    </div>
                    {balance.overpaidCents > 0 && <p className="text-sm text-amber-600 dark:text-amber-400">المدفوع زيادة عن أصل الدين بمقدار {money(balance.overpaidCents)}.</p>}
                    {balance.installments.length > 0 ? <details open={focused === debt.id || undefined} className="rounded-xl bg-subtle px-3 py-2 text-sm">
                      <summary className="cursor-pointer">جدول السداد ({balance.installments.length})</summary>
                      <ul className="mt-2 space-y-1">
                        {balance.installments.map(row => <li key={row.dueDate} className="flex justify-between gap-2"><bdi>{row.dueDate}</bdi><strong>{money(row.amountCents)}</strong></li>)}
                      </ul>
                      {debt.reminderTime && <p className="mt-2 text-xs text-slate-500">التذكير في يوم القسط الساعة <bdi>{debt.reminderTime}</bdi></p>}
                    </details> : <p className="text-sm text-emerald-600 dark:text-emerald-400">تم سداد الدين</p>}
                    {!readOnly && <div className="flex flex-wrap gap-2">
                      {balance.remainingCents > 0 && <button type="button" className={primary} onClick={() => pay(debt)}>
                        <Wallet className="me-1 inline size-4" />{direction === 'owed_to_me' ? 'تسجيل استلام دفعة' : 'تسجيل سداد دفعة'}
                      </button>}
                      <button type="button" className={secondary} onClick={() => setAdditionalFor(debt)}>
                        <Plus className="me-1 inline size-4" />تقسيط جديد
                      </button>
                    </div>}
                  </article>;
                })}
              </div>
            </div>;
          })}
        </div>
      </div>;
    })}
    {additionalFor && <DebtEditor additionalFor={additionalFor} close={() => setAdditionalFor(undefined)} />}
    {editing && <DebtEditor editing={editing} close={() => setEditing(undefined)} />}
    {profileEditor && <DebtProfileEditor editing={profileEditor === 'new' ? undefined : profileEditor} close={() => setProfileEditor(undefined)} />}
  </section>;
}

function useDebtContact(profile?: DebtProfile, fallbackName?: string) {
  const { people } = useLifeOS();
  const [profileId, setProfileId] = useState(profile?.id ?? '');
  const [personId, setPersonId] = useState(profile?.personId ?? '');
  const person = people.find(item => item.id === personId);
  const form = useContactForm(person, profile ?? { name: fallbackName });
  function choosePerson(id: string) {
    const next = people.find(item => item.id === id);
    setPersonId(id);
    form.setDraft(contactDraft(next));
  }
  function chooseProfile(next?: DebtProfile) {
    setProfileId(next?.id ?? '');
    setPersonId(next?.personId ?? '');
    form.setDraft(contactDraft(people.find(item => item.id === next?.personId), next));
  }
  function finish() {
    const details = finishContact(form.draft, person);
    return typeof details === 'string' ? details : { profileId: profileId || undefined, personId: person?.id, details };
  }
  return { form, person, people, profileId, choosePerson, chooseProfile, finish };
}

function FinanceContactFields({ contact, choose, error }: {
  contact: ReturnType<typeof useDebtContact>;
  choose: boolean;
  error: (message: string) => void;
}) {
  return <div className="space-y-3">
    {choose && contact.people.length > 0 && <label className="block text-sm">جهة من العلاقات
      <ThemedSelect aria-label="ربط بالعلاقات" className={financeField} value={contact.person?.id ?? ''}
        disabled={contact.form.photoBusy} onValueChange={contact.choosePerson}>
        <option value="">إضافة شخص جديد في العلاقات</option>
        {contact.people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
      </ThemedSelect>
    </label>}
    <ContactFields form={contact.form} existing={contact.person} error={error} />
  </div>;
}

function DebtProfileEditor({ editing, close }: { editing?: DebtProfile; close: () => void }) {
  const { saveDebtProfile } = useLifeOS();
  const contact = useDebtContact(editing);
  const [error, setError] = useState('');
  return <DebtDialog title={editing ? 'تعديل ملف الشخص' : 'إضافة ملف شخص'} close={close}
    busy={contact.form.photoBusy} submit={() => {
      const identity = contact.finish();
      if (typeof identity === 'string') return setError(identity);
      saveDebtProfile(identity);
      close();
    }}>
    <FinanceContactFields contact={contact} choose={!editing || !contact.person} error={setError} />
    {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
  </DebtDialog>;
}

export function DebtEditor({ editing, additionalFor, direction: startingDirection, close, onSaved }: {
  editing?: DebtItem; additionalFor?: DebtItem; direction?: DebtItem['direction']; close: () => void; onSaved?: (id: string, plan: DebtItem) => void;
}) {
  const { wallets, debtProfiles, transactions, saveDebt, addDebtInstallment, pushToast } = useLifeOS();
  const source = editing ?? additionalFor;
  const existingProfile = debtProfiles.find(profile => profile.id === source?.profileId);
  const fixedContact = Boolean(additionalFor && existingProfile);
  const fixedCurrency = editing?.currency ?? (additionalFor ? additionalFor.currency ?? 'ج.م' : undefined);
  const initial = editing ? debtBalance(editing, transactions) : undefined;
  const contact = useDebtContact(existingProfile, source?.person);
  const [direction, setDirection] = useState(source?.direction ?? startingDirection ?? 'owed_to_me');
  const [title, setTitle] = useState(editing?.title ?? (additionalFor ? 'تقسيط إضافي' : ''));
  const [amount, setAmount] = useState(editing ? String(editing.totalAmount) : '');
  const [initialPaid, setInitialPaid] = useState(String(editing?.paidAmount ?? 0));
  const [walletId, setWalletId] = useState(source?.walletId ?? '');
  const [mode, setMode] = useState<PlanMode>((initial?.installments.length ?? 0) > 1 ? 'manual' : 'single');
  const [months, setMonths] = useState(String(Math.max(initial?.installments.length ?? 0, 1)));
  const [first, setFirst] = useState(initial?.installments[0]?.dueDate || editing?.nextDueDate || todayIso());
  const [manual, setManual] = useState<DraftRow[]>(() => initial?.installments.map(row => ({ dueDate: row.dueDate, amount: String(row.amountCents / 100) })) ?? []);
  const [remind, setRemind] = useState(Boolean(source?.reminderTime || editing && !editing.paymentPlan));
  const [reminderTime, setReminderTime] = useState(source?.reminderTime ?? '09:00');
  const [error, setError] = useState('');
  const paidFromLedger = (initial?.paidCents ?? 0) - moneyCents(editing?.paidAmount ?? 0);
  const parsedAmount = parseTransactionAmount(amount);
  const parsedPaid = parseTransactionAmount(initialPaid);
  const principal = moneyCents(parsedAmount);
  const previousPaid = moneyCents(parsedPaid);
  const remaining = Math.max(0, principal - previousPaid - paidFromLedger);
  const count = mode === 'single' ? 1 : wholeNumber(months, 1, maxDebtInstallments);
  const scheduled = splitDebtCents(remaining, monthlyDebtDates(first, count ?? 0));
  const custom = scheduled.map((row, index) => ({
    dueDate: manual[index]?.dueDate ?? row.dueDate,
    amount: manual[index]?.amount ?? String(row.amountCents / 100),
  }));
  const currency = fixedCurrency ?? wallets.find(wallet => wallet.id === walletId)?.currency ?? 'ج.م';
  const plan = mode === 'manual' ? custom.map(row => ({ dueDate: row.dueDate, amountCents: moneyCents(parseTransactionAmount(row.amount)) })) : scheduled;
  const updateRow = (index: number, patch: DraftRow) => setManual(previous => {
    const next = [...previous];
    next[index] = { ...next[index], ...patch };
    return next;
  });

  function save() {
    const identity = contact.finish();
    if (!fixedContact && typeof identity === 'string') return setError(identity);
    if (!title.trim()) return setError('اكتب وصف الدين.');
    if (!Number.isFinite(parsedAmount) || principal <= 0 || !Number.isFinite(parsedPaid) || previousPaid < 0 ||
        previousPaid + paidFromLedger > principal) return setError('راجع إجمالي الدين والمبلغ المدفوع بالفعل.');
    if (remaining && (!count || count > remaining || !isDebtDate(first))) return setError('اختَر عدد أقساط وتاريخ بداية صالحين.');
    if (remaining && remind && !reminderTime) return setError('اختَر ساعة التذكير.');
    const invalid = validateDebtSchedule(remaining, plan);
    if (invalid) return setError(invalid);
    const value: DebtTerms = { direction, title: title.trim(),
      totalAmount: principal / 100, paidAmount: previousPaid / 100, currency, nextDueDate: plan[0]?.dueDate || first,
      installmentAmount: plan.length > 1 ? plan[0].amountCents / 100 : undefined, walletId: walletId || undefined,
      paymentPlan: plan, planPaymentIds: initial?.payments.map(tx => tx.id) ?? [],
      reminderTime: remind && Boolean(remaining) ? reminderTime : undefined };
    const details = typeof identity === 'string' ? undefined : identity;
    const saved = additionalFor
      ? addDebtInstallment(additionalFor.id, value, details)
      : details && saveDebt(value, details, editing?.id);
    if (!saved) return setError('خطة الدين الأصلية أو ملف الشخص لم يعد متاحًا.');
    if (remind && remaining) void taskNotificationHint().then(message => {
      if (message) pushToast({ message, tone: 'info', undoLabel: 'إعداد الإشعارات', onUndo: openNotificationGuide });
    });
    onSaved?.(saved.id, saved);
    close();
  }

  return <DebtDialog title={editing ? 'تعديل خطة السداد' : additionalFor ? 'تقسيط جديد' : 'إضافة خطة سداد'} close={close} submit={save} busy={contact.form.photoBusy}
    trash={editing && <TrashRecordButton kind="debts" id={editing.id} label={editing.title} text="نقل للسلة" after={close} />}>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm">اتجاه الدين
        <ThemedSelect aria-label="اتجاه الدين" className={financeField} value={direction} disabled={Boolean(additionalFor || initial?.payments.length)}
          onValueChange={value => setDirection(value as DebtItem['direction'])}>
          <option value="owed_to_me">فلوس ليا</option><option value="i_owe">فلوس عليّا</option>
        </ThemedSelect>
      </label>
      {!additionalFor && debtProfiles.length > 0 && <label className="text-sm">الملف المالي
        <ThemedSelect aria-label="الملف المالي" className={financeField} value={contact.profileId} disabled={contact.form.photoBusy}
          onValueChange={id => contact.chooseProfile(debtProfiles.find(item => item.id === id))}>
          <option value="">ملف شخص جديد</option>
          {debtProfiles.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
        </ThemedSelect>
      </label>}
    </div>
    {fixedContact ? <p className="rounded-xl bg-subtle p-3 text-sm">{existingProfile?.name}</p>
      : <FinanceContactFields contact={contact} choose error={setError} />}
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm sm:col-span-2">وصف الدين<input required maxLength={140} className={financeField} value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label className="text-sm">{additionalFor ? 'مبلغ التقسيط الجديد' : 'إجمالي الدين'}<input inputMode="decimal" required className={financeField} value={amount} onChange={event => setAmount(event.target.value)} /></label>
      {!additionalFor && <label className="text-sm">مدفوع سابقًا خارج المعاملات<input inputMode="decimal" required className={financeField} value={initialPaid}
        onChange={event => setInitialPaid(event.target.value)} /></label>}
      <label className="text-sm sm:col-span-2">المحفظة الافتراضية
        <ThemedSelect aria-label="المحفظة الافتراضية" className={financeField} value={walletId} onValueChange={setWalletId}>
          <option value="">اختيارها وقت السداد</option>
          {wallets.filter(wallet => !fixedCurrency || wallet.currency === fixedCurrency).map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
        </ThemedSelect>
      </label>
    </div>
    <p className="text-sm font-semibold">المتبقي للجدولة {formatCurrency(remaining / 100, false, currency)}</p>
    {remaining > 0 && <fieldset className="space-y-3 rounded-xl border border-slate-300/70 dark:border-slate-700 bg-subtle p-3">
      <legend className="px-2 text-sm font-bold">خطة السداد</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">طريقة السداد
          <ThemedSelect aria-label="طريقة السداد" className={financeField} value={mode} onValueChange={value => {
            setMode(value as PlanMode);
            if (value === 'manual') setManual([]);
          }}>
            <option value="single">دفعة واحدة</option><option value="even">أقساط شهرية متساوية</option><option value="manual">أقساط شهرية مخصصة</option>
          </ThemedSelect>
        </label>
        <label className="text-sm">{mode === 'single' ? 'تاريخ السداد' : 'تاريخ أول قسط'}
          <DateField aria-label={mode === 'single' ? 'تاريخ السداد' : 'تاريخ أول قسط'} required className={financeField} value={first}
            onValueChange={value => { setFirst(value); setManual(previous => previous.map(row => ({ amount: row?.amount }))); }} />
        </label>
        {mode !== 'single' && <label className="text-sm">عدد الشهور<input inputMode="numeric" className={financeField} value={months}
          maxLength={3} onChange={event => setMonths(event.target.value)} /></label>}
      </div>
      {mode === 'manual' && <div className="max-h-60 space-y-2 overflow-auto">
        {custom.map((row, index) => <div key={index} className="grid grid-cols-2 gap-2">
          <DateField aria-label={'موعد قسط ' + (index + 1)} required className={financeField} value={row.dueDate}
            onValueChange={value => { if (index === 0) setFirst(value); updateRow(index, { dueDate: value }); }} />
          <label className="text-xs">مبلغ قسط {index + 1}<input inputMode="decimal" className={financeField} value={row.amount}
            onChange={event => updateRow(index, { amount: event.target.value })} /></label>
        </div>)}
      </div>}
      {mode === 'even' && scheduled.length > 0 && <p className="text-xs text-slate-500">
        {scheduled.length} قسط، أول قسط {formatCurrency(scheduled[0].amountCents / 100, false, currency)}
      </p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={remind} onChange={event => setRemind(event.target.checked)} />
        تذكير يوم السداد</label>
      {remind && <TimeField aria-label="وقت تذكير القسط" required className={financeField} value={reminderTime} onValueChange={setReminderTime} />}
    </fieldset>}
    {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
  </DebtDialog>;
}

function DebtDialog({ title, close, submit, children, trash, busy }: {
  title: string; close: () => void; submit: () => void; children: ReactNode; trash?: ReactNode; busy?: boolean;
}) {
  return <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/65 p-3" onClick={event => { event.stopPropagation(); close(); }}>
    <form role="dialog" aria-modal="true" aria-label={title} onClick={event => event.stopPropagation()}
      onSubmit={event => { event.preventDefault(); event.stopPropagation(); if (!busy) submit(); }}
      className="w-full max-w-xl max-h-[90dvh] overflow-auto space-y-4 rounded-2xl border border-slate-300/60 dark:border-slate-700 bg-surface p-4 shadow-xl">
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <button type="button" aria-label="إغلاق خطة الدين" className="grid size-10 place-items-center rounded-xl bg-raised" onClick={close}><X className="size-4" /></button>
      </header>
      {children}
      <footer className="flex flex-wrap justify-between gap-2 pt-2">
        <div className="flex gap-2">
          <button type="submit" className={primary} disabled={busy}>حفظ</button>
          <button type="button" className={secondary} onClick={close}>إلغاء</button>
        </div>
        {trash}
      </footer>
    </form>
  </div>;
}
