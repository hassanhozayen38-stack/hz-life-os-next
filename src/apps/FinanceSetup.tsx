import { useState, type FormEvent } from 'react';
import { useLifeOS } from '../store/LifeOSContext';
import { TODAY_ISO } from '../utils/lifeOsLogic';
import type { BudgetItem, DebtItem, SavingsGoalItem, WalletItem } from '../types/lifeos';
import { WalletMark } from '../components/WalletMark';
import { TrashRecordButton } from '../components/TrashRecordButton';
import { walletColor, walletDefaultColor, walletInstitutions, walletKinds } from '../data/wallets';

export type FinanceForm =
  | { type: 'wallet'; editing?: WalletItem }
  | { type: 'budget'; editing?: BudgetItem }
  | { type: 'goal'; editing?: SavingsGoalItem }
  | { type: 'debt'; editing?: DebtItem };

const field = 'block w-full mt-1 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-inset p-2';
const names = { wallet: 'المحفظة', budget: 'الميزانية', goal: 'هدف الادخار', debt: 'الدين' };

export function FinanceSetup({ form, close }: { form: FinanceForm; close: () => void }) {
  const { wallets, saveWallet, saveBudget, saveSavingsGoal, saveDebt } = useLifeOS();
  const [error, setError] = useState('');
  const existingWallet = form.type === 'wallet' ? form.editing : undefined;
  const [kind, setKind] = useState<WalletItem['kind']>(existingWallet?.kind ?? 'cash');
  const [institutionId, setInstitutionId] = useState(existingWallet?.institutionId ?? '');
  const [customColor, setCustomColor] = useState(existingWallet?.color);
  const choices = walletInstitutions(kind);
  const selectedColor = walletColor(customColor, kind, institutionId);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    const num = (key: string) => Number(text(key));
    const id = form.editing?.id;
    const title = text('title');
    const amount = num('amount');
    const color = form.type === 'debt' ? '#14B8A6' : form.editing?.color ?? '#14B8A6';
    if (!title || !Number.isFinite(amount)) return setError('أدخل الاسم والمبلغ');
    if (form.type === 'wallet') {
      const previous = form.editing;
      const updates = { name: title, kind, institutionId: choices.some(item => item.id === institutionId) ? institutionId : undefined, color: selectedColor };
      if (previous) {
        saveWallet({ ...previous, ...updates, balance: previous.openingBalance === undefined ? amount : previous.balance,
          openingBalance: previous.openingBalance === undefined ? undefined : amount }, id);
      } else {
        saveWallet({ ...updates, currency: 'ج.م', balance: amount, openingBalance: amount, includeInTotal: true, iconName: 'Wallet' }, id);
      }
    } else if (form.type === 'budget') {
      saveBudget({ category: title, limit: amount, spent: 0, color }, id);
    } else if (form.type === 'goal') {
      if (num('current') > amount) return setError('المبلغ المدخر أكبر من الهدف');
      saveSavingsGoal({ title, target: amount, current: num('current'), dueDate: text('date'), color }, id);
    } else {
      if (num('paid') > amount) return setError('المدفوع أكبر من إجمالي الدين');
      saveDebt({ title, direction: text('direction') as DebtItem['direction'], person: text('person'),
        totalAmount: amount, paidAmount: num('paid'), nextDueDate: text('date'),
        installmentAmount: num('installment') || undefined, walletId: text('wallet') || undefined }, id);
    }
    close();
  }
  const editing = form.editing;
  const collection = { wallet: 'wallets', budget: 'budgets', goal: 'savingsGoals', debt: 'debts' } as const;
  const title = form.type === 'wallet' ? form.editing?.name : form.type === 'budget' ? form.editing?.category : form.editing?.title;
  const amount = form.type === 'wallet' ? form.editing?.openingBalance ?? form.editing?.balance
    : form.type === 'budget' ? form.editing?.limit : form.type === 'goal' ? form.editing?.target : form.editing?.totalAmount;
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 backdrop-blur-sm p-4" onClick={close}>
    <form onSubmit={submit} onClick={event => event.stopPropagation()} aria-label={'إدارة ' + names[form.type]} role="dialog"
      className="max-h-[90vh] overflow-auto w-full max-w-md rounded-2xl p-5 bg-surface border border-slate-200 dark:border-slate-800 space-y-3 text-sm">
      <h2 className="font-bold">{editing ? 'تعديل ' : 'إضافة '}{names[form.type]}</h2>
      <label className="block text-xs">{form.type === 'budget' ? 'اسم فئة المصروف بالضبط' : 'الاسم'}<input name="title" required className={field} defaultValue={title} /></label>
      <label className="block text-xs">{form.type === 'wallet' ? existingWallet && existingWallet.openingBalance === undefined ? 'الرصيد الحالي' : 'الرصيد الافتتاحي' : 'المبلغ الإجمالي'}<input name="amount" required type="number"
        min={form.type === 'wallet' ? undefined : '0.01'} step={form.type === 'wallet' ? 'any' : '0.01'} className={field} defaultValue={amount ?? (form.type === 'wallet' ? 0 : undefined)} /></label>
      {form.type === 'wallet' && <>
        <label className="block text-xs">نوع المحفظة<select className={field} value={kind} onChange={event => {
          setKind(event.target.value as WalletItem['kind']);
          setInstitutionId('');
          setCustomColor(undefined);
        }}>
          {Object.entries(walletKinds).filter(([value]) => value !== 'card' || existingWallet?.kind === 'card')
            .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        {choices.length > 0 && <label className="block text-xs">{kind === 'bank' ? 'البنك' : kind === 'mobile' ? 'شركة المحمول' : 'شبكة البطاقة'}
          <select className={field} value={institutionId} onChange={event => { setInstitutionId(event.target.value); setCustomColor(undefined); }}>
            <option value="">اختر {kind === 'bank' ? 'البنك' : kind === 'mobile' ? 'شركة المحمول' : 'شبكة البطاقة'}</option>
            {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
          <div className="flex items-center justify-center rounded-xl p-1 text-white" style={{ backgroundColor: selectedColor }}>
            <WalletMark kind={kind} institutionId={institutionId} />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">لون المحفظة
            <input type="color" className="h-8 w-10 cursor-pointer rounded" value={selectedColor} onChange={event => setCustomColor(event.target.value)} />
          </label>
          {selectedColor !== walletDefaultColor(kind, institutionId) && <button type="button" className="text-xs underline" onClick={() => setCustomColor(undefined)}>استعادة اللون الافتراضي</button>}
        </div>
      </>}
      {form.type === 'goal' && <label className="block text-xs">المدخر حاليًا<input name="current" type="number" min="0" step="0.01" className={field} defaultValue={form.editing?.current ?? 0} /></label>}
      {form.type === 'debt' && <>
        <label className="block text-xs">الطرف الآخر<input name="person" required className={field} defaultValue={form.editing?.person} /></label>
        <label className="block text-xs">النوع<select className={field} defaultValue={form.editing?.direction} name="direction">
          <option value="i_owe">عليّ</option><option value="owed_to_me">لي</option>
        </select></label>
        <label className="block text-xs">المبلغ المدفوع<input name="paid" type="number" min="0" step="0.01" className={field} defaultValue={form.editing?.paidAmount ?? 0} /></label>
        <label className="block text-xs">قيمة القسط<input name="installment" type="number" min="0" step="0.01" className={field} defaultValue={form.editing?.installmentAmount} /></label>
        <label className="block text-xs">محفظة القسط<select className={field} name="wallet" defaultValue={form.editing?.walletId}>
          <option value="">اختر محفظة</option>{wallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
        </select></label>
      </>}
      {(form.type === 'goal' || form.type === 'debt') && <label className="block text-xs">التاريخ<input name="date" type="date" required className={field}
        defaultValue={(form.type === 'goal' ? form.editing?.dueDate : form.editing?.nextDueDate) ?? TODAY_ISO} /></label>}
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2"><button type="submit" className="rounded-lg bg-sky-600 text-white px-4 py-2 text-xs">حفظ</button>
          <button type="button" onClick={close} className="text-xs px-2">إلغاء</button></div>
        {editing && <TrashRecordButton kind={collection[form.type]} id={editing.id} label={title ?? names[form.type]} text="نقل للسلة" after={close} />}
      </div>
    </form>
  </div>;
}
