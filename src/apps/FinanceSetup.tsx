import { ThemedSelect } from '../components/Picker';
import { DateField } from '../components/DateTimePicker';
import { ColorField } from '../components/ColorPicker';
import { useState, type FormEvent } from 'react';
import { useLifeOS } from '../store/LifeOSContext';
import { TODAY_ISO } from '../utils/lifeOsLogic';
import type { BudgetItem, SavingsGoalItem, WalletItem } from '../types/lifeos';
import { WalletMark } from '../components/WalletMark';
import { TrashRecordButton } from '../components/TrashRecordButton';
import { walletColor, walletDefaultColor, walletInstitutions, walletKinds } from '../data/wallets';

export type FinanceForm =
  | { type: 'wallet'; editing?: WalletItem }
  | { type: 'budget'; editing?: BudgetItem }
  | { type: 'goal'; editing?: SavingsGoalItem };

const field = 'block w-full mt-1 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-inset p-2';
const names = { wallet: 'المحفظة', budget: 'الميزانية', goal: 'هدف الادخار' };

export function FinanceSetup({ form, close }: { form: FinanceForm; close: () => void }) {
  const { saveWallet, saveBudget, saveSavingsGoal } = useLifeOS();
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
    const color = form.editing?.color ?? '#14B8A6';
    if (!title || !Number.isFinite(amount)) return setError('أدخل الاسم والمبلغ');
    if (form.type === 'goal' && !text('date')) return setError('اختَر تاريخ الاستحقاق.');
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
    } else {
      if (num('current') > amount) return setError('المبلغ المدخر أكبر من الهدف');
      saveSavingsGoal({ title, target: amount, current: num('current'), dueDate: text('date'), color }, id);
    }
    close();
  }
  const editing = form.editing;
  const collection = { wallet: 'wallets', budget: 'budgets', goal: 'savingsGoals' } as const;
  const title = form.type === 'wallet' ? form.editing?.name : form.type === 'budget' ? form.editing?.category : form.editing?.title;
  const amount = form.type === 'wallet' ? form.editing?.openingBalance ?? form.editing?.balance
    : form.type === 'budget' ? form.editing?.limit : form.editing?.target;
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 backdrop-blur-sm p-4" onClick={close}>
    <form onSubmit={submit} onClick={event => event.stopPropagation()} aria-label={'إدارة ' + names[form.type]} role="dialog"
      className="max-h-[90vh] overflow-auto w-full max-w-md rounded-2xl p-5 bg-surface border border-slate-200 dark:border-slate-800 space-y-3 text-sm">
      <h2 className="font-bold">{editing ? 'تعديل ' : 'إضافة '}{names[form.type]}</h2>
      <label className="block text-xs">{form.type === 'budget' ? 'اسم فئة المصروف بالضبط' : 'الاسم'}<input name="title" required className={field} defaultValue={title} /></label>
      <label className="block text-xs">{form.type === 'wallet' ? existingWallet && existingWallet.openingBalance === undefined ? 'الرصيد الحالي' : 'الرصيد الافتتاحي' : 'المبلغ الإجمالي'}<input name="amount" required type="number"
        min={form.type === 'wallet' ? undefined : '0.01'} step={form.type === 'wallet' ? 'any' : '0.01'} className={field} defaultValue={amount ?? (form.type === 'wallet' ? 0 : undefined)} /></label>
      {form.type === 'wallet' && <>
        <label className="block text-xs">نوع المحفظة<ThemedSelect aria-label="نوع المحفظة" className={field} value={kind} onValueChange={selectedValue => {
          setKind(selectedValue as WalletItem['kind']);
          setInstitutionId('');
          setCustomColor(undefined);
        }}>
          {Object.entries(walletKinds).filter(([value]) => value !== 'card' || existingWallet?.kind === 'card')
            .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </ThemedSelect></label>
        {choices.length > 0 && <label className="block text-xs">{kind === 'bank' ? 'البنك' : kind === 'mobile' ? 'شركة المحمول' : 'شبكة البطاقة'}
          <ThemedSelect aria-label={kind === 'bank' ? 'البنك' : kind === 'mobile' ? 'شركة المحمول' : 'شبكة البطاقة'} className={field} value={institutionId} onValueChange={selectedValue => { setInstitutionId(selectedValue); setCustomColor(undefined); }}>
            <option value="">اختر {kind === 'bank' ? 'البنك' : kind === 'mobile' ? 'شركة المحمول' : 'شبكة البطاقة'}</option>
            {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </ThemedSelect>
        </label>}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
          <div className="flex items-center justify-center rounded-xl p-1 text-white" style={{ backgroundColor: selectedColor }}>
            <WalletMark kind={kind} institutionId={institutionId} />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">لون المحفظة
            <ColorField aria-label="لون المحفظة" className="w-20 cursor-pointer" value={selectedColor} onValueChange={setCustomColor} />
          </label>
          {selectedColor !== walletDefaultColor(kind, institutionId) && <button type="button" className="text-xs underline" onClick={() => setCustomColor(undefined)}>استعادة اللون الافتراضي</button>}
        </div>
      </>}
      {form.type === 'goal' && <label className="block text-xs">المدخر حاليًا<input name="current" type="number" min="0" step="0.01" className={field} defaultValue={form.editing?.current ?? 0} /></label>}
      {form.type === 'goal' && <label className="block text-xs">التاريخ<DateField aria-label="التاريخ" name="date" required className={field}
        defaultValue={form.editing?.dueDate ?? TODAY_ISO} /></label>}
      {error && <p role="alert" className="text-xs text-rose-500">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2"><button type="submit" className="rounded-lg bg-sky-600 text-white px-4 py-2 text-xs">حفظ</button>
          <button type="button" onClick={close} className="text-xs px-2">إلغاء</button></div>
        {editing && <TrashRecordButton kind={collection[form.type]} id={editing.id} label={title ?? names[form.type]} text="نقل للسلة" after={close} />}
      </div>
    </form>
  </div>;
}
