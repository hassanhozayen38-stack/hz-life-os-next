import { ThemedSelect } from '../components/Picker';
import { DateField } from '../components/DateTimePicker';
import { ColorField } from '../components/ColorPicker';
import { useMemo, useState, type FormEvent } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import { formatCurrency, TODAY_ISO } from '../utils/lifeOsLogic';
import type { BudgetItem, CardNetworkId, SavingsGoalItem, WalletItem } from '../types/lifeos';
import { WalletCardMini, WalletCardVisual } from '../components/WalletCardVisual';
import { TrashRecordButton } from '../components/TrashRecordButton';
import {
  cardNetworks,
  resolveWalletIssuer,
  resolveWalletNetwork,
  supportsCardNetwork,
  walletColor,
  walletIssuers,
  walletKinds,
  walletLogo,
} from '../data/wallets';
import { CARD_ACCENT_SWATCHES, cardDesignsFor, resolveCardDesign } from '../data/walletCards';

export type FinanceForm =
  | { type: 'wallet'; editing?: WalletItem }
  | { type: 'budget'; editing?: BudgetItem }
  | { type: 'goal'; editing?: SavingsGoalItem };

const field = 'block w-full mt-1 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-inset p-2';
const names = { wallet: 'المحفظة', budget: 'الميزانية', goal: 'هدف الادخار' };

type IssuerTab = 'all' | 'bank' | 'fintech' | 'mobile';

export function FinanceSetup({ form, close }: { form: FinanceForm; close: () => void }) {
  const { saveWallet, saveBudget, saveSavingsGoal } = useLifeOS();
  const [error, setError] = useState('');
  const existingWallet = form.type === 'wallet' ? form.editing : undefined;

  const initialIssuer = existingWallet ? resolveWalletIssuer(existingWallet)?.id ?? '' : '';
  const initialNetwork = existingWallet ? resolveWalletNetwork(existingWallet) : undefined;

  const [walletName, setWalletName] = useState(existingWallet?.name ?? '');
  const [walletAmount, setWalletAmount] = useState(
    String(existingWallet?.openingBalance ?? existingWallet?.balance ?? 0),
  );
  const [kind, setKind] = useState<WalletItem['kind']>(existingWallet?.kind ?? 'debit');
  const [institutionId, setInstitutionId] = useState(initialIssuer);
  const [cardNetwork, setCardNetwork] = useState<CardNetworkId | ''>(initialNetwork ?? '');
  const [cardDesignId, setCardDesignId] = useState<string>(existingWallet?.cardDesignId ?? '');
  const [cardAccent, setCardAccent] = useState<string | undefined>(existingWallet?.cardAccent);
  const [issuerSearch, setIssuerSearch] = useState('');
  const [issuerTab, setIssuerTab] = useState<IssuerTab>('all');

  const issuers = useMemo(() => walletIssuers(kind), [kind]);
  const availableCategories = useMemo(() => {
    const cats = new Set(issuers.map(i => i.category));
    return cats;
  }, [issuers]);

  const filteredIssuers = useMemo(() => {
    const q = issuerSearch.trim().toLowerCase();
    return issuers.filter(item => {
      if (issuerTab !== 'all' && item.category !== issuerTab) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q) || item.domain.toLowerCase().includes(q);
    });
  }, [issuers, issuerSearch, issuerTab]);

  const designs = useMemo(() => cardDesignsFor(kind, institutionId || undefined), [kind, institutionId]);
  const activeDesign = useMemo(
    () =>
      resolveCardDesign({
        kind,
        institutionId: institutionId || undefined,
        cardDesignId: cardDesignId || undefined,
        cardAccent,
        color: existingWallet?.color ?? '#315978',
      }),
    [kind, institutionId, cardDesignId, cardAccent, existingWallet?.color],
  );

  const selectedColor = cardAccent ?? activeDesign.accent ?? walletColor(existingWallet?.color, kind, institutionId);
  const previewBalance = Number.isFinite(Number(walletAmount)) ? Number(walletAmount) : 0;

  function handleKindChange(nextKind: WalletItem['kind']) {
    setKind(nextKind);
    const nextIssuers = walletIssuers(nextKind);
    const stillValid = nextIssuers.some(i => i.id === institutionId);
    const nextInst = stillValid ? institutionId : '';
    setInstitutionId(nextInst);
    setIssuerTab('all');
    if (!supportsCardNetwork(nextKind)) setCardNetwork('');
    const nextDesigns = cardDesignsFor(nextKind, nextInst || undefined);
    setCardDesignId(nextDesigns[0]?.id ?? '');
    setCardAccent(undefined);
  }

  function handleSelectIssuer(nextId: string) {
    setInstitutionId(nextId);
    const nextDesigns = cardDesignsFor(kind, nextId || undefined);
    const first = nextDesigns[0];
    setCardDesignId(first?.id ?? '');
    if (supportsCardNetwork(kind) && !cardNetwork && first?.defaultNetwork) {
      setCardNetwork(first.defaultNetwork);
    }
    setCardAccent(undefined);
  }

  function handleSelectDesign(designId: string) {
    setCardDesignId(designId);
    const picked = designs.find(d => d.id === designId);
    if (picked?.defaultNetwork && supportsCardNetwork(kind) && !cardNetwork) {
      setCardNetwork(picked.defaultNetwork);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    const num = (key: string) => Number(text(key));
    const id = form.editing?.id;
    const title = form.type === 'wallet' ? walletName.trim() : text('title');
    const amount = form.type === 'wallet' ? Number(walletAmount) : num('amount');
    const color = form.editing?.color ?? '#14B8A6';
    if (!title || !Number.isFinite(amount)) return setError('أدخل الاسم والمبلغ');
    if (form.type === 'goal' && !text('date')) return setError('اختَر تاريخ الاستحقاق.');
    if (form.type === 'wallet') {
      const previous = form.editing;
      const validIssuer = issuers.some(item => item.id === institutionId) ? institutionId : undefined;
      const validNetwork: CardNetworkId | undefined = supportsCardNetwork(kind) && cardNetwork ? cardNetwork : undefined;
      const updates: Partial<WalletItem> = {
        name: title,
        kind,
        institutionId: validIssuer,
        cardNetwork: validNetwork,
        cardDesignId: activeDesign.id,
        cardAccent: cardAccent && /^#[0-9a-f]{6}$/i.test(cardAccent) ? cardAccent : undefined,
        color: selectedColor,
      };
      if (previous) {
        saveWallet(
          {
            ...previous,
            ...updates,
            balance: previous.openingBalance === undefined ? amount : previous.balance,
            openingBalance: previous.openingBalance === undefined ? undefined : amount,
          },
          id,
        );
      } else {
        saveWallet(
          {
            name: title,
            kind,
            institutionId: validIssuer,
            cardNetwork: validNetwork,
            cardDesignId: activeDesign.id,
            cardAccent: updates.cardAccent,
            color: selectedColor,
            currency: 'ج.م',
            balance: amount,
            openingBalance: amount,
            includeInTotal: true,
            iconName: 'Wallet',
          },
          id,
        );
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
  const amount =
    form.type === 'wallet'
      ? form.editing?.openingBalance ?? form.editing?.balance
      : form.type === 'budget'
        ? form.editing?.limit
        : form.editing?.target;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 backdrop-blur-sm p-4" onClick={close}>
      <form
        onSubmit={submit}
        onClick={event => event.stopPropagation()}
        aria-label={'إدارة ' + names[form.type]}
        role="dialog"
        className={`max-h-[92vh] overflow-auto w-full ${
          form.type === 'wallet' ? 'max-w-xl' : 'max-w-md'
        } rounded-2xl p-5 bg-surface border border-slate-200 dark:border-slate-800 space-y-4 text-sm`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-base">
            {editing ? 'تعديل ' : 'إضافة '}
            {names[form.type]}
          </h2>
          {form.type === 'wallet' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              <Sparkles className="h-3 w-3" />
              كتالوج كروت مصر
            </span>
          )}
        </div>

        {/* Live Card Preview for Wallet */}
        {form.type === 'wallet' && (
          <div className="mx-auto w-full max-w-sm">
            <WalletCardVisual
              compact
              wallet={{
                name: walletName || 'اسم البطاقة أو الحساب',
                kind,
                institutionId: institutionId || undefined,
                cardNetwork: supportsCardNetwork(kind) && cardNetwork ? cardNetwork : undefined,
                cardDesignId: activeDesign.id,
                cardAccent,
                color: selectedColor,
                currency: existingWallet?.currency ?? 'ج.م',
              }}
              balanceLabel={formatCurrency(previewBalance, false, existingWallet?.currency ?? 'ج.م')}
            />
          </div>
        )}

        {/* Name & Balance */}
        <div className={form.type === 'wallet' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'space-y-3'}>
          <label className="block text-xs font-medium">
            {form.type === 'budget' ? 'اسم فئة المصروف بالضبط' : 'الاسم'}
            {form.type === 'wallet' ? (
              <input
                name="title"
                required
                className={field}
                value={walletName}
                onChange={e => setWalletName(e.target.value)}
                placeholder="مثال: Telda، CIB، الأهلي ميزة..."
              />
            ) : (
              <input name="title" required className={field} defaultValue={title} />
            )}
          </label>

          <label className="block text-xs font-medium">
            {form.type === 'wallet'
              ? existingWallet && existingWallet.openingBalance === undefined
                ? 'الرصيد الحالي'
                : 'الرصيد الافتتاحي'
              : 'المبلغ الإجمالي'}
            {form.type === 'wallet' ? (
              <input
                name="amount"
                required
                type="number"
                step="any"
                className={field}
                value={walletAmount}
                onChange={e => setWalletAmount(e.target.value)}
              />
            ) : (
              <input
                name="amount"
                required
                type="number"
                min="0.01"
                step="0.01"
                className={field}
                defaultValue={amount}
              />
            )}
          </label>
        </div>

        {form.type === 'wallet' && (
          <>
            {/* Wallet Kind */}
            <label className="block text-xs font-medium">
              نوع المحفظة / البطاقة
              <ThemedSelect
                aria-label="نوع المحفظة"
                className={field}
                value={kind}
                onValueChange={selectedValue => handleKindChange(selectedValue as WalletItem['kind'])}
              >
                {Object.entries(walletKinds)
                  .filter(([value]) => value !== 'card' || existingWallet?.kind === 'card')
                  .map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
              </ThemedSelect>
            </label>

            {/* Bank / Finance Company Picker */}
            {issuers.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">البنك أو شركة التمويل والدفع</span>
                  <div className="flex flex-wrap gap-1">
                    {([
                      ['all', 'الكل'],
                      ...(availableCategories.has('bank') ? [['bank', 'البنوك']] : []),
                      ...(availableCategories.has('fintech') ? [['fintech', 'شركات التمويل / Fintech']] : []),
                      ...(availableCategories.has('mobile') ? [['mobile', 'كاش الموبايل']] : []),
                    ] as [IssuerTab, string][]).map(([tabId, label]) => (
                      <button
                        key={tabId}
                        type="button"
                        onClick={() => setIssuerTab(tabId)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                          issuerTab === tabId
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={issuerSearch}
                    onChange={e => setIssuerSearch(e.target.value)}
                    placeholder="ابحث عن بنك أو شركة (الأهلي، CIB، Telda، Lucky، valU، فوري...)"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-inset py-1.5 pr-8 pl-2 text-xs"
                  />
                </div>

                <div className="grid max-h-40 grid-cols-2 sm:grid-cols-3 gap-1.5 overflow-y-auto pt-1">
                  <button
                    type="button"
                    onClick={() => handleSelectIssuer('')}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-right text-[11px] transition ${
                      !institutionId
                        ? 'border-sky-500 bg-sky-500/10 font-bold text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    <span className="truncate">بدون جهة محددة</span>
                  </button>
                  {filteredIssuers.map(item => {
                    const logo = walletLogo(item.id);
                    const isSelected = institutionId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectIssuer(item.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-right text-[11px] transition ${
                          isSelected
                            ? 'border-sky-500 bg-sky-500/10 font-bold text-sky-700 dark:text-sky-300'
                            : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                      >
                        {logo && (
                          <span className="flex h-6 w-9 shrink-0 items-center justify-center rounded bg-white p-0.5 ring-1 ring-black/10">
                            <img src={logo} alt={item.name} className="max-h-full max-w-full object-contain" />
                          </span>
                        )}
                        <span className="truncate">{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Card Network Selector (Visa / Mastercard / Meeza) */}
            {supportsCardNetwork(kind) && (
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 p-3">
                <div className="text-xs font-bold">شبكة البطاقة (Visa / Mastercard / ميزة)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setCardNetwork('')}
                    aria-pressed={cardNetwork === ''}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                      cardNetwork === ''
                        ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-bold'
                        : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    بدون شبكة
                  </button>
                  {cardNetworks.map(net => {
                    const logo = walletLogo(net.id);
                    const active = cardNetwork === net.id;
                    return (
                      <button
                        key={net.id}
                        type="button"
                        onClick={() => setCardNetwork(net.id as CardNetworkId)}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition ${
                          active
                            ? 'border-sky-500 bg-sky-500/10 font-bold text-sky-700 dark:text-sky-300 ring-1 ring-sky-500'
                            : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                      >
                        {logo && (
                          <span className="flex h-5 w-8 items-center justify-center rounded bg-white p-0.5 ring-1 ring-black/10">
                            <img src={logo} alt={net.name} className="max-h-full max-w-full object-contain" />
                          </span>
                        )}
                        <span className="truncate">{net.id === 'meeza' ? 'ميزة' : net.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Card Style Picker */}
            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">اختر شكل الكارت</span>
                <span className="text-[11px] text-slate-500">{designs.length} تصميم متاح</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1">
                {designs.map(design => (
                  <WalletCardMini
                    key={design.id}
                    design={design}
                    selected={activeDesign.id === design.id}
                    accentOverride={activeDesign.id === design.id ? cardAccent : undefined}
                    onClick={() => handleSelectDesign(design.id)}
                  />
                ))}
              </div>
            </div>

            {/* Optional Accent Color Override */}
            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">لون الـ Accent للكارت (اختياري)</span>
                {cardAccent && (
                  <button
                    type="button"
                    className="text-[11px] font-medium text-sky-600 dark:text-sky-400 underline"
                    onClick={() => setCardAccent(undefined)}
                  >
                    استعادة لون الكارت الافتراضي
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {CARD_ACCENT_SWATCHES.map(hex => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`اختيار لون ${hex}`}
                    onClick={() => setCardAccent(hex)}
                    className={`h-6 w-6 rounded-full transition ring-offset-2 ring-offset-white dark:ring-offset-slate-900 ${
                      (cardAccent ?? '').toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-sky-500 scale-110' : 'ring-1 ring-black/15 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <label className="flex items-center gap-1.5 text-[11px] font-medium mr-auto">
                  <span>مخصص</span>
                  <ColorField
                    aria-label="لون الـ Accent للكارت"
                    className="w-16 cursor-pointer"
                    value={selectedColor}
                    onValueChange={setCardAccent}
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {form.type === 'goal' && (
          <label className="block text-xs">
            المدخر حاليًا
            <input name="current" type="number" min="0" step="0.01" className={field} defaultValue={form.editing?.current ?? 0} />
          </label>
        )}
        {form.type === 'goal' && (
          <label className="block text-xs">
            التاريخ
            <DateField aria-label="التاريخ" name="date" required className={field} defaultValue={form.editing?.dueDate ?? TODAY_ISO} />
          </label>
        )}
        {error && (
          <p role="alert" className="text-xs text-rose-500">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 text-xs font-semibold">
              حفظ
            </button>
            <button type="button" onClick={close} className="text-xs px-2">
              إلغاء
            </button>
          </div>
          {editing && (
            <TrashRecordButton kind={collection[form.type]} id={editing.id} label={title ?? names[form.type]} text="نقل للسلة" after={close} />
          )}
        </div>
      </form>
    </div>
  );
}
