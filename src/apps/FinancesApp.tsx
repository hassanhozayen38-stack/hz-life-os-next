import type { DebtItem } from '../types/lifeos';
import { DebtBoard, DebtEditor, financeField } from './Debts';
import { debtBalance, debtTransactionType, moneyCents } from '../vault/debtPlans';
import { ThemedSelect } from '../components/Picker';
import { DateField, MonthField, TimeField } from '../components/DateTimePicker';
import { FinanceShareDialog } from './FinanceShare';
import type { TransferFee } from '../vault/financeRecords';
import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderTree,
  Link2,
  Pencil,
  PieChart,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { WalletMark } from '../components/WalletMark';
import { walletColor, walletInstitution, walletKinds } from '../data/wallets';
import {
  EXPENSE_PRIORITY_LIST,
  EXPENSE_PRIORITY_META,
  ExpensePriorityBadge,
  ExpensePriorityEmoji,
  FINANCE_CATEGORIES,
  FinanceCategoryBadge,
  findFinanceCategoryVisual,
  type FinanceCategoryGroup,
} from '../data/financeCategories';
import { bankRows, csvCell, type BankRow } from '../vault/csv';
import { downloadText } from '../vault/download';
import { FinanceSetup, type FinanceForm } from './FinanceSetup';
import { ExpenseCategoryReport } from './ExpenseCategoryReport';
import { useLifeOS } from '../store/LifeOSContext';
import type { ExpensePriority, TransactionItem, TransactionType } from '../types/lifeos';
import {
  computeExpensePriorityReport,
  computeFinanceSummary,
  formatCurrency,
  getDefaultExpensePriority,
  parseTransactionAmount,
  TODAY_ISO,
  validateTransactionInput,
} from '../utils/lifeOsLogic';

interface PrefilledCategory {
  type: TransactionType;
  category: string;
  subCategory?: string;
}

export function FinancesApp({ readOnly = false }: { readOnly?: boolean }) {
  const {
    wallets,
    toggleWalletInclude,
    transactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    categoryPriorityOverrides,
    setCategoryDefaultPriority,
    budgets,
    savingsGoals,
    debts,
    settings,
    updateSettings,
    pushToast,
    focusedItemId,
    clearFocusedItem,
  } = useLifeOS();

  const [tab, setTab] = useState<
    'overview' | 'transactions' | 'reports' | 'categories' | 'budgets' | 'debts'
  >('overview');
  const [txPriorityFilter, setTxPriorityFilter] = useState<'all' | ExpensePriority>('all');
  const [reportSelectedTier, setReportSelectedTier] = useState<'all' | ExpensePriority>('all');
  const [catGroupTab, setCatGroupTab] = useState<FinanceCategoryGroup>('expense');
  const [catSearch, setCatSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState<TransactionItem>();
  const [removing, setRemoving] = useState<TransactionItem>();
  const [prefilledCat, setPrefilledCat] = useState<PrefilledCategory | null>(null);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [setup, setSetup] = useState<FinanceForm>();
  const [newDebt, setNewDebt] = useState(false);
  const [paying, setPaying] = useState<DebtItem>();
  const [focusDebt, setFocusDebt] = useState<string>();
  const [period, setPeriod] = useState<'month' | 'day' | 'all'>('month');
  const [reportDate, setReportDate] = useState(TODAY_ISO);

  React.useEffect(() => {
    if (focusedItemId === 'debts' || debts.some(debt => debt.id === focusedItemId)) {
      setTab('debts');
      setFocusDebt(focusedItemId === 'debts' ? undefined : focusedItemId ?? undefined);
      clearFocusedItem();
    }
  }, [focusedItemId, debts, clearFocusedItem]);

  const cashflow = useMemo(() => Array.from({ length: 3 }, (_, index) => {
    const [year, month] = TODAY_ISO.split('-').map(Number);
    const date = new Date(year, month - 3 + index, 1);
    const prefix = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const rows = transactions.filter(row => row.date.startsWith(prefix));
    return {
      month: new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(date),
      inc: rows.filter(row => row.type === 'income').reduce((sum, row) => sum + row.amount, 0),
      exp: rows.filter(row => row.type === 'expense').reduce((sum, row) => sum + row.amount, 0),
    };
  }), [transactions]);
  const maximumCashflow = Math.max(1, ...cashflow.flatMap(month => [month.inc, month.exp]));
  const transactionActions = (tx: TransactionItem) => readOnly ? null : <div className="flex items-center gap-1 shrink-0">
    <button type="button" className="p-2 rounded-lg hover:bg-raised" title="تعديل المعاملة" aria-label="تعديل المعاملة" onClick={() => setEditing(tx)}><Pencil className="size-4" /></button>
  </div>;

  const reportRows = useMemo(() => transactions.filter(transaction => period === 'all' ||
    (period === 'day' ? transaction.date === reportDate : transaction.date.startsWith(reportDate.slice(0, 7)))
  ), [transactions, period, reportDate]);
  const exportReport = () => {
    const lines = [['date', 'type', 'amount', 'currency', 'category', 'subCategory', 'priority', 'note'],
      ...reportRows.map(transaction => [
        transaction.date, transaction.type, transaction.amount, transaction.currency, transaction.category,
        transaction.subCategory ?? '', transaction.type === 'expense' ? transaction.priority ??
          getDefaultExpensePriority(transaction.category, transaction.subCategory, categoryPriorityOverrides) : '', transaction.note,
      ])];
    void downloadText('HZ-Life-OS-finances-' + reportDate + '.csv', '\uFEFF' + lines.map(line => line.map(csvCell).join(',')).join('\r\n'), 'text/csv')
      .catch(error => pushToast({ tone: 'error', message: error.message }));
  };

  const summary = useMemo(() => computeFinanceSummary(wallets, transactions), [wallets, transactions]);
  const priorityReport = useMemo(
    () => computeExpensePriorityReport(tab === 'reports' ? reportRows : transactions, categoryPriorityOverrides),
    [reportRows, tab, transactions, categoryPriorityOverrides]
  );
  const hidden = settings.privacyHidden;

  // Group transactions by day (with optional priority filter)
  const groupedByDay = useMemo(() => {
    const map = new Map<string, typeof transactions>();
    for (const tx of transactions) {
      if (txPriorityFilter !== 'all') {
        if (tx.type !== 'expense') continue;
        const resolved =
          tx.priority ??
          getDefaultExpensePriority(tx.category, tx.subCategory, categoryPriorityOverrides);
        if (resolved !== txPriorityFilter) continue;
      }
      const arr = map.get(tx.date) ?? [];
      arr.push(tx);
      map.set(tx.date, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [transactions, txPriorityFilter, categoryPriorityOverrides]);

  // Filtered categories for the dedicated Masarif-style Categories tab
  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return FINANCE_CATEGORIES.filter((c) => c.group === catGroupTab)
      .map((parent) => {
        if (!q) return parent;
        const parentMatches =
          parent.name.toLowerCase().includes(q) || (parent.subtitle?.toLowerCase().includes(q) ?? false);
        const matchingChildren = (parent.children ?? []).filter((ch) => ch.name.toLowerCase().includes(q));
        if (parentMatches) return parent;
        if (matchingChildren.length > 0) return { ...parent, children: matchingChildren };
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [catGroupTab, catSearch]);

  // Filtered expense transactions for the Priority Report detail table
  const reportExpenses = useMemo(() => {
    return transactions
      .filter((tx) => tx.type === 'expense')
      .map((tx) => ({
        tx,
        resolvedPriority:
          tx.priority ??
          getDefaultExpensePriority(tx.category, tx.subCategory, categoryPriorityOverrides),
      }))
      .filter((item) => reportSelectedTier === 'all' || item.resolvedPriority === reportSelectedTier);
  }, [transactions, reportSelectedTier, categoryPriorityOverrides]);

  const openModalWithCategory = (group: FinanceCategoryGroup, category: string, subCategory?: string) => {
    const txType: TransactionType =
      category === 'تحويل رصيد' ? 'transfer' : group === 'income' ? 'income' : 'expense';
    setPrefilledCat({ type: txType, category, subCategory });
    setShowAddModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Header with Privacy Mask Reveal Toggle + Quick Add + CSV Preview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">الماليات</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تصنيفات رئيسية وفرعية بأيقونات ملوّنة · أولوية المصاريف (أساسي / عادي / ترفيهي) وتقرير التوازن
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateSettings({ privacyHidden: !hidden })}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-semibold flex items-center gap-1.5"
          >
            {hidden ? <Eye className="w-4 h-4 text-sky-500" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
            <span>{hidden ? 'إظهار الأرقام' : 'إخفاء الأرقام'}</span>
          </button>

          {!readOnly && <button type="button" onClick={() => setSharing(true)} className="h-9 px-3 rounded-xl bg-surface border border-slate-500/25 text-xs font-semibold flex items-center gap-1.5">
            <Link2 className="size-4 text-sky-500" /> رابط مشاهدة
          </button>}
          {!readOnly && <button
            type="button"
            onClick={() => setShowCsvModal(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-medium flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-500" />
            <span>استيراد CSV</span>
          </button>}

          {!readOnly && <button
            type="button"
            onClick={() => {
              setPrefilledCat(null);
              setShowAddModal(true);
            }}
            className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>معاملة / تحويل جديد</span>
          </button>}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="max-w-full overflow-x-auto">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 w-fit shrink-0">
          {([
            ['overview', 'نظرة عامة والمحافظ'],
            ['transactions', 'المعاملات اليومية'],
            ['reports', 'تقارير المصروفات'],
            ['categories', 'الأقسام والتصنيفات'],
            ['budgets', 'الميزانيات وأهداف الادخار'],
            ['debts', 'الديون والأقساط'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === id ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {!readOnly && tab === 'overview' && <button className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs" onClick={() => setSetup({ type: 'wallet' })}>إضافة محفظة</button>}
        {!readOnly && tab === 'budgets' && <>
          <button className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs" onClick={() => setSetup({ type: 'budget' })}>إضافة ميزانية</button>
          <button className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs" onClick={() => setSetup({ type: 'goal' })}>إضافة هدف ادخار</button>
        </>}
        {tab === 'reports' && <>
          <ThemedSelect aria-label="فترة التقرير" className="rounded-lg border dark:border-slate-700 dark:bg-surface px-2 py-2 text-xs" value={period}
            onValueChange={selectedValue => setPeriod(selectedValue as typeof period)}>
            <option value="month">شهري</option><option value="day">يومي</option><option value="all">كل الفترات</option>
          </ThemedSelect>
          {period === 'month' && <MonthField aria-label="شهر التقرير" value={reportDate} className="px-2 text-xs" onValueChange={setReportDate} />}
          {period === 'day' && <DateField aria-label="تاريخ التقرير" required value={reportDate} className="px-2 text-xs" onValueChange={setReportDate} />}
          <button type="button" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs" onClick={exportReport}>تصدير التقرير CSV</button>
        </>}
      </div>
      {sharing && !readOnly && <FinanceShareDialog close={() => setSharing(false)} />}
      {setup && !readOnly && <FinanceSetup form={setup} close={() => setSetup(undefined)} />}
      {newDebt && !readOnly && <DebtEditor close={() => setNewDebt(false)} />}

      {/* KPI Row (Strictly tabular figures & transfers separated) */}
      {tab !== 'reports' && <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface">
          <div className="text-xs text-slate-500">إجمالي المحافظ المدرجة</div>
          <div className="text-2xl font-bold font-mono-num mt-1">{formatCurrency(summary.totalBalance, hidden)}</div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface">
          <div className="text-xs text-slate-500">إجمالي الدخل</div>
          <div className="text-2xl font-bold font-mono-num text-emerald-500 mt-1">
            +{formatCurrency(summary.totalIncome, hidden)}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface">
          <div className="text-xs text-slate-500">إجمالي المصروفات</div>
          <div className="text-2xl font-bold font-mono-num text-rose-500 mt-1">
            -{formatCurrency(summary.totalExpense, hidden)}
          </div>
        </div>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface">
          <div className="text-xs text-slate-500">تحويلات بين المحافظ (مستقلة)</div>
          <div className="text-2xl font-bold font-mono-num text-sky-500 mt-1">
            {formatCurrency(summary.totalTransfers, hidden)}
          </div>
        </div>
      </section>}


      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Compact 3-Tier Expense Priority Summary Card (Green Happy / Yellow Meh / Red Wow) */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">توزيع المصاريف حسب الأولوية (أساسي · عادي · ترفيهي)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{priorityReport.insight}</p>
              </div>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1.5 shrink-0"
              >
                <PieChart className="w-3.5 h-3.5" />
                <span>فتح التقرير الكامل</span>
              </button>
            </div>

            {/* Stacked Proportion Bar */}
            <div
              className="h-3.5 rounded-full bg-muted dark:bg-strong overflow-hidden flex"
              aria-label="شريط نسب المصاريف حسب الأولوية"
            >
              {priorityReport.tiers.map((tier) => {
                const meta = EXPENSE_PRIORITY_META[tier.priority];
                if (tier.percentage <= 0) return null;
                return (
                  <div
                    key={tier.priority}
                    style={{ width: `${tier.percentage}%`, backgroundColor: meta.color }}
                    className="h-full transition-all"
                    title={`${meta.label}: ${tier.percentage}%`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {priorityReport.tiers.map((tier) => {
                const meta = EXPENSE_PRIORITY_META[tier.priority];
                return (
                  <button
                    key={tier.priority}
                    type="button"
                    onClick={() => {
                      setReportSelectedTier(tier.priority);
                      setTab('reports');
                    }}
                    className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 hover:border-sky-500/40 flex items-center justify-between gap-3 text-right transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ExpensePriorityEmoji priority={tier.priority} size="md" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{meta.label}</div>
                        <div className="text-[11px] text-slate-500">{tier.count} مصروف</div>
                      </div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-sm font-bold font-mono-num" style={{ color: meta.color }}>
                        {tier.percentage}%
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {formatCurrency(tier.total, hidden)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Colored Wallet Cards */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold">المحافظ (Wallets)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {wallets.map((w) => (
                <div
                  key={w.id}
                  className="p-4 rounded-2xl text-white flex flex-col justify-between gap-4"
                  style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${walletColor(w.color, w.kind, w.institutionId)} 62%, #101322), #151a28)` }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <WalletMark kind={w.kind} institutionId={w.institutionId} />
                    <label className="flex items-center gap-1.5 text-[11px] bg-black/20 px-2 py-1 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={w.includeInTotal}
                        disabled={readOnly}
                        onChange={() => toggleWalletInclude(w.id)}
                        className="accent-white"
                      />
                      <span>في الإجمالي</span>
                    </label>
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                      <span className="min-w-0 wrap-anywhere">{w.name}</span>
                      {!readOnly && <button type="button" aria-label={`تعديل محفظة ${w.name}`} onClick={() => setSetup({ type: 'wallet', editing: w })} className="rounded-md bg-black/20 px-2 py-1 text-xs font-medium hover:bg-black/35">تعديل</button>}
                    </div>
                    <div className="mt-1 text-[11px] text-white/85">{walletKinds[w.kind]}{walletInstitution(w.kind, w.institutionId) ? ' · ' + walletInstitution(w.kind, w.institutionId)?.name : ''}</div>
                    <div className="text-xl font-bold font-mono-num mt-0.5">
                      {formatCurrency(w.balance, hidden, w.currency)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Visual Income vs Expense & Recent Transactions with Circular Category Icons */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">مقارنة التدفق المالي بين الفترات</h2>
                <span className="text-xs text-slate-500">آخر ٣ شهور</span>
              </div>
              <div className="grid grid-cols-3 gap-4 items-end h-40 pt-4">
                {cashflow.map((m) => (
                  <div key={m.month} className="flex flex-col items-center gap-2 h-full justify-end">
                    <div className="flex items-end gap-2 h-28 w-full justify-center">
                      <div className="w-6 rounded-t-lg bg-emerald-500/85" style={{ height: `${m.inc / maximumCashflow * 100}%` }} title="دخل" />
                      <div className="w-6 rounded-t-lg bg-rose-500/80" style={{ height: `${m.exp / maximumCashflow * 100}%` }} title="مصروف" />
                    </div>
                    <span className="text-xs text-slate-500">{m.month}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">أحدث المعاملات</h2>
                <button
                  type="button"
                  onClick={() => setTab('transactions')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                >
                  <FolderTree className="w-3.5 h-3.5" />
                  <span>كل المعاملات</span>
                </button>
              </div>
              <div className="space-y-2">
                {!transactions.length && <p className="text-sm text-slate-500">مفيش معاملات مسجلة.</p>}
                {transactions.slice(0, 5).map((tx) => {
                  const w = wallets.find((x) => x.id === tx.walletId);
                  const toW = wallets.find((x) => x.id === tx.toWalletId);
                  const catVisual = findFinanceCategoryVisual(
                    tx.category,
                    tx.subCategory,
                    tx.type === 'income' ? 'income' : 'expense'
                  );
                  const resolvedPriority =
                    tx.type === 'expense'
                      ? tx.priority ??
                        getDefaultExpensePriority(tx.category, tx.subCategory, categoryPriorityOverrides)
                      : null;
                  return (
                    <div
                      key={tx.id}
                      className="p-2.5 rounded-xl bg-subtle flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FinanceCategoryBadge {...catVisual} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold truncate flex items-center gap-1.5">
                            <span className="truncate">
                              {tx.category}
                              {tx.subCategory ? ` · ${tx.subCategory}` : ''}
                            </span>
                            {resolvedPriority && <ExpensePriorityEmoji priority={resolvedPriority} size="xs" />}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {tx.type === 'transfer'
                              ? `${w?.name ?? ''} ← ${toW?.name ?? ''}`
                              : `${w?.name ?? ''} · ${tx.note || tx.date}`}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono-num font-bold shrink-0 ${
                          tx.type === 'income'
                            ? 'text-emerald-500'
                            : tx.type === 'expense'
                              ? 'text-rose-500'
                              : 'text-sky-500'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄'}{' '}
                        {formatCurrency(tx.amount, hidden)}
                      </span>
                      {transactionActions(tx)}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Day-Grouped Transactions with Priority Filter + Inline Emoji Re-classification */}
      {tab === 'transactions' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTxPriorityFilter('all')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  txPriorityFilter === 'all'
                    ? 'bg-sky-600 text-white'
                    : 'bg-surface border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                كل المعاملات
              </button>
              {EXPENSE_PRIORITY_LIST.map((meta) => {
                const active = txPriorityFilter === meta.id;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => setTxPriorityFilter(meta.id)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      active
                        ? meta.activeButtonClass
                        : 'bg-surface border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <ExpensePriorityEmoji priority={meta.id} size="xs" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
            {!readOnly && <span className="text-xs text-slate-500">يمكنك تغيير أولوية المصروف بالضغط على الإيموجي بجانبه</span>}
          </div>

          {groupedByDay.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-10 text-center text-sm text-slate-500">
              لا توجد معاملات مطابقة لهذا التصنيف حاليًا.
            </div>
          ) : (
            groupedByDay.map(([day, list]) => (
              <div
                key={day}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-subtle border-b border-slate-200 dark:border-slate-800 text-xs font-mono-num font-semibold text-slate-500">
                  {day === TODAY_ISO ? `اليوم (${day})` : day}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {list.map((tx) => {
                    const w = wallets.find((x) => x.id === tx.walletId);
                    const toW = wallets.find((x) => x.id === tx.toWalletId);
                    const catVisual = findFinanceCategoryVisual(
                      tx.category,
                      tx.subCategory,
                      tx.type === 'income' ? 'income' : 'expense'
                    );
                    const resolvedPriority: ExpensePriority | null =
                      tx.type === 'expense'
                        ? tx.priority ??
                          getDefaultExpensePriority(tx.category, tx.subCategory, categoryPriorityOverrides)
                        : null;
                    return (
                      <div key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FinanceCategoryBadge {...catVisual} size="md" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold flex flex-wrap items-center gap-2">
                              <span>
                                {tx.category}
                                {tx.subCategory ? ` / ${tx.subCategory}` : ''}
                              </span>
                              {resolvedPriority && <ExpensePriorityBadge priority={resolvedPriority} compact />}
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span>
                                {tx.type === 'transfer' ? `من ${w?.name} إلى ${toW?.name}` : w?.name}
                              </span>
                              {tx.note && (
                                <>
                                  <span>·</span>
                                  <span>{tx.note}</span>
                                </>
                              )}
                              {tx.splitNote && (
                                <>
                                  <span>·</span>
                                  <span>{tx.splitNote}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          {!readOnly && resolvedPriority && (
                            <div
                              className="flex items-center gap-1 p-1 rounded-xl bg-muted dark:bg-inset border border-slate-200/70 dark:border-slate-800"
                              role="group"
                              aria-label={`تغيير أولوية ${tx.category}`}
                            >
                              {EXPENSE_PRIORITY_LIST.map((m) => {
                                const isSel = resolvedPriority === m.id;
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => updateTransaction(tx.id, { priority: m.id })}
                                    title={`تعيين كـ ${m.label}`}
                                    aria-label={`تعيين ${tx.category} كـ ${m.label}`}
                                    aria-pressed={isSel}
                                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                                      isSel
                                        ? 'bg-surface dark:bg-raised ring-2 ring-sky-500 scale-105 shadow-sm'
                                        : 'opacity-45 hover:opacity-100'
                                    }`}
                                  >
                                    <ExpensePriorityEmoji priority={m.id} size="sm" />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <div className="text-left min-w-[78px]">
                            <div
                              className={`text-sm font-bold font-mono-num ${
                                tx.type === 'income'
                                  ? 'text-emerald-500'
                                  : tx.type === 'expense'
                                    ? 'text-rose-500'
                                    : 'text-sky-500'
                              }`}
                            >
                              {formatCurrency(tx.amount, hidden)}
                            </div>
                            <div className="text-[11px] font-mono-num text-slate-400">{tx.time}</div>
                          </div>
                          {transactionActions(tx)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Dedicated 3-Tier Expense Priority Report (أساسي / عادي / ترفيهي) */}
      {tab === 'reports' && (
        <section className="space-y-5">
          {/* Top Visual Report Banner: Interactive SVG Donut Chart + 3 Emoji KPI Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Donut Chart Card */}
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 flex flex-col items-center justify-between gap-4">
              <div className="w-full flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">تقرير أولوية المصاريف</h2>
                  <p className="text-xs text-slate-500">تحليل تلقائي حسب أساسي · عادي · ترفيهي</p>
                </div>
                {reportSelectedTier !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setReportSelectedTier('all')}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    عرض الكل
                  </button>
                )}
              </div>

              <PriorityDonutChart
                tiers={priorityReport.tiers}
                totalExpense={priorityReport.totalExpense}
                hidden={hidden}
                selectedTier={reportSelectedTier}
                onSelectTier={(p) => setReportSelectedTier((prev) => (prev === p ? 'all' : p))}
              />

              <div className="w-full p-3 rounded-xl bg-sky-500/8 border border-sky-500/20 text-xs text-slate-700 dark:text-slate-200 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                <span>{priorityReport.insight}</span>
              </div>
            </div>

            {/* 3 Interactive Priority Tier Cards */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-3.5">
              {priorityReport.tiers.map((tier) => {
                const meta = EXPENSE_PRIORITY_META[tier.priority];
                const isSelected = reportSelectedTier === tier.priority;
                return (
                  <div
                    key={tier.priority}
                    className={`rounded-2xl border p-4 bg-surface transition-all space-y-3 ${
                      isSelected
                        ? 'border-sky-500 ring-2 ring-sky-500/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setReportSelectedTier((prev) => (prev === tier.priority ? 'all' : tier.priority))}
                        className="flex items-center gap-3 text-right min-w-0 flex-1"
                      >
                        <ExpensePriorityEmoji priority={tier.priority} size="lg" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-slate-900 dark:text-white">{meta.label}</span>
                            <span className="text-[11px] text-slate-500 font-mono-num">({tier.count} معاملة)</span>
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {meta.shortDesc} · {meta.recommendedRange}
                          </div>
                        </div>
                      </button>

                      <div className="text-left shrink-0">
                        <div className="text-xl font-bold font-mono-num" style={{ color: meta.color }}>
                          {tier.percentage}%
                        </div>
                        <div className="text-xs font-mono-num text-slate-600 dark:text-slate-300 font-semibold">
                          {formatCurrency(tier.total, hidden)}
                        </div>
                      </div>
                    </div>

                    <div className="h-2.5 rounded-full bg-muted dark:bg-strong overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${tier.percentage}%`, backgroundColor: meta.color }}
                      />
                    </div>

                    {/* Top categories driving this priority tier */}
                    {tier.topCategories.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {tier.topCategories.slice(0, 4).map((slice) => {
                          const vis = findFinanceCategoryVisual(slice.category, slice.subCategory, 'expense');
                          return (
                            <div
                              key={`${slice.category}/${slice.subCategory ?? ''}`}
                              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-subtle border border-slate-200/70 dark:border-slate-800 text-xs"
                            >
                              <FinanceCategoryBadge {...vis} size="xs" />
                              <span className="font-medium">
                                {slice.subCategory ? `${slice.category} · ${slice.subCategory}` : slice.category}
                              </span>
                              <span className="font-mono-num text-slate-500">
                                {formatCurrency(slice.amount, hidden)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detailed Expense List inside Report with Live Re-Classification */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">
                  تفاصيل المصاريف ({reportExpenses.length})
                  {reportSelectedTier !== 'all' ? ` — ${EXPENSE_PRIORITY_META[reportSelectedTier].label}` : ''}
                </h3>
                <p className="text-xs text-slate-500">
                  تغيير أولوية أي معاملة هنا يحدّث الرسم البياني ونسب التقرير لحظيًا
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReportSelectedTier('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    reportSelectedTier === 'all'
                      ? 'bg-sky-600 text-white'
                      : 'bg-muted text-slate-600 dark:text-slate-300'
                  }`}
                >
                  الكل
                </button>
                {EXPENSE_PRIORITY_LIST.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setReportSelectedTier(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                      reportSelectedTier === m.id
                        ? m.activeButtonClass
                        : 'bg-muted text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <ExpensePriorityEmoji priority={m.id} size="xs" />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {reportExpenses.map(({ tx, resolvedPriority }) => {
                const catVisual = findFinanceCategoryVisual(tx.category, tx.subCategory, 'expense');
                return (
                  <div key={tx.id} className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FinanceCategoryBadge {...catVisual} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold flex items-center gap-2 flex-wrap">
                          <span>
                            {tx.category}
                            {tx.subCategory ? ` / ${tx.subCategory}` : ''}
                          </span>
                          <ExpensePriorityBadge priority={resolvedPriority} compact />
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {tx.date} · {tx.note || 'بدون ملاحظة'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      {!readOnly && <div className="flex items-center gap-1 p-1 rounded-xl bg-muted dark:bg-inset border border-slate-200/70 dark:border-slate-800">
                        {EXPENSE_PRIORITY_LIST.map((m) => {
                          const isSel = resolvedPriority === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => updateTransaction(tx.id, { priority: m.id })}
                              title={`تغيير إلى ${m.label}`}
                              aria-label={`تغيير أولوية ${tx.category} إلى ${m.label}`}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                                isSel
                                  ? 'bg-surface dark:bg-raised ring-2 ring-sky-500 scale-105 shadow-sm'
                                  : 'opacity-45 hover:opacity-100'
                              }`}
                            >
                              <ExpensePriorityEmoji priority={m.id} size="sm" />
                            </button>
                          );
                        })}
                      </div>}
                      <span className="text-sm font-bold font-mono-num text-rose-500 min-w-[78px] text-left">
                        {formatCurrency(tx.amount, hidden)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {tab === 'reports' && <ExpenseCategoryReport transactions={reportRows} hidden={hidden} />}

      {/* Masarif-Style Categories Directory with Default Priority Badges & Customization */}
      {tab === 'categories' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">الأقسام والتصنيفات</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  اضغط على القسم لتسجيل معاملة عليه مباشرة (رئيسي أو فرعي)، ويمكنك تعديل الأولوية الافتراضية لكل قسم من الإيموجي بجانبه
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted w-full sm:w-72">
                {([
                  ['income', 'الدخل'],
                  ['expense', 'المصروف'],
                  ['debt', 'الديون'],
                ] as [FinanceCategoryGroup, string][]).map(([g, label]) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setCatGroupTab(g)}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      catGroupTab === g
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="بحث في الأقسام الرئيسية والفرعية..."
                aria-label="بحث في الأقسام"
                className="w-full h-10 pr-10 pl-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredCategories.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                لا توجد أقسام مطابقة لبحث «{catSearch}».
              </div>
            ) : (
              filteredCategories.map((parent) => {
                const showDefaultPriority = parent.group === 'expense' || parent.id === 'debt-pay';
                const parentDefaultPrio = getDefaultExpensePriority(
                  parent.name,
                  undefined,
                  categoryPriorityOverrides
                );
                return (
                  <div key={parent.id}>
                    {/* Parent Category Row — directly selectable without subcategory */}
                    <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2 hover:bg-subtle dark:hover:bg-raised transition-colors">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => openModalWithCategory(parent.group, parent.name)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-right"
                      >
                        <FinanceCategoryBadge
                          iconName={parent.iconName}
                          bgFrom={parent.bgFrom}
                          bgTo={parent.bgTo}
                          iconColor={parent.iconColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>{parent.name}</span>
                            {showDefaultPriority && (
                              <ExpensePriorityBadge priority={parentDefaultPrio} compact />
                            )}
                          </div>
                          {parent.subtitle && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{parent.subtitle}</div>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {!readOnly && showDefaultPriority && (
                          <div
                            className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-muted dark:bg-inset border border-slate-200/70 dark:border-slate-800"
                            role="group"
                            aria-label={`الأولوية الافتراضية لقسم ${parent.name}`}
                          >
                            {EXPENSE_PRIORITY_LIST.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setCategoryDefaultPriority(parent.name, undefined, m.id)}
                                title={`تعيين الافتراضي: ${m.label}`}
                                aria-label={`تعيين افتراضي ${parent.name} إلى ${m.label}`}
                                className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                                  parentDefaultPrio === m.id
                                    ? 'bg-surface dark:bg-raised ring-1 ring-sky-500 shadow-sm'
                                    : 'opacity-40 hover:opacity-100'
                                }`}
                              >
                                <ExpensePriorityEmoji priority={m.id} size="xs" />
                              </button>
                            ))}
                          </div>
                        )}
                        {!readOnly && <button
                          type="button"
                          onClick={() => openModalWithCategory(parent.group, parent.name)}
                          className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline px-1.5 py-1"
                        >
                          {parent.children?.length ? 'رئيسي مباشر +' : 'تسجيل +'}
                        </button>}
                      </div>
                    </div>

                    {/* Indented Subcategory Rows */}
                    {parent.children && parent.children.length > 0 && (
                      <div className="bg-subtle/60 dark:bg-inset divide-y divide-slate-100 dark:divide-slate-800/60 border-t border-slate-100 dark:border-slate-800/70">
                        {parent.children.map((sub) => {
                          const subDefaultPrio = getDefaultExpensePriority(
                            parent.name,
                            sub.name,
                            categoryPriorityOverrides
                          );
                          return (
                            <div
                              key={sub.id}
                              className="pr-10 sm:pr-14 pl-4 sm:pl-5 py-2.5 flex items-center justify-between gap-2 hover:bg-muted/80 dark:hover:bg-raised transition-colors"
                            >
                              <button
                                type="button"
                                disabled={readOnly}
                        onClick={() => openModalWithCategory(parent.group, parent.name, sub.name)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-right"
                              >
                                <FinanceCategoryBadge
                                  iconName={sub.iconName}
                                  bgFrom={sub.bgFrom}
                                  bgTo={sub.bgTo}
                                  iconColor={sub.iconColor}
                                  size="sm"
                                />
                                <div className="flex items-center gap-2 flex-wrap min-w-0">
                                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                    {sub.name}
                                  </span>
                                  {showDefaultPriority && (
                                    <ExpensePriorityBadge priority={subDefaultPrio} compact />
                                  )}
                                </div>
                              </button>

                              <div className="flex items-center gap-2 shrink-0">
                                {!readOnly && showDefaultPriority && (
                                  <div
                                    className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-lg bg-surface dark:bg-inset border border-slate-200/70 dark:border-slate-800"
                                    role="group"
                                    aria-label={`الأولوية الافتراضية لقسم ${sub.name}`}
                                  >
                                    {EXPENSE_PRIORITY_LIST.map((m) => (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setCategoryDefaultPriority(parent.name, sub.name, m.id)}
                                        title={`تعيين الافتراضي: ${m.label}`}
                                        aria-label={`تعيين افتراضي ${sub.name} إلى ${m.label}`}
                                        className={`w-6 h-6 rounded-md flex items-center justify-center transition-all ${
                                          subDefaultPrio === m.id
                                            ? 'bg-muted dark:bg-raised ring-1 ring-sky-500 shadow-sm'
                                            : 'opacity-40 hover:opacity-100'
                                        }`}
                                      >
                                        <ExpensePriorityEmoji priority={m.id} size="xs" />
                                      </button>
                                    ))}
                                  </div>
                                )}
                                {!readOnly && <button
                                  type="button"
                                  onClick={() => openModalWithCategory(parent.group, parent.name, sub.name)}
                                  className="text-[11px] text-slate-500 hover:text-sky-500 px-1.5 py-1"
                                >
                                  فرعي +
                                </button>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Budgets & Savings Goals */}
      {tab === 'budgets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold">الميزانيات الشهرية حسب التصنيف</h2>
            {budgets.map((b) => {
              const pct = Math.min(100, Math.round((b.spent / b.limit) * 100));
              const vis = findFinanceCategoryVisual(b.category, undefined, 'expense');
              const defPrio = getDefaultExpensePriority(b.category, undefined, categoryPriorityOverrides);
              return (
                <div key={b.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold flex items-center gap-2">
                      <FinanceCategoryBadge {...vis} size="xs" />
                      <span>{b.category}{!readOnly && <button type="button" onClick={() => setSetup({ type: 'budget', editing: b })} className="mr-2 text-xs text-sky-500">تعديل</button>}</span>
                      <ExpensePriorityEmoji priority={defPrio} size="xs" />
                    </span>
                    <span className="font-mono-num text-slate-500">
                      {formatCurrency(b.spent, hidden)} / {formatCurrency(b.limit, hidden)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted dark:bg-strong overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: pct > 85 ? '#F59E0B' : b.color }}
                    />
                  </div>
                </div>
              );
            })}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold">أهداف الادخار</h2>
            {savingsGoals.map((g) => {
              const pct = Math.round((g.current / g.target) * 100);
              return (
                <div key={g.id} className="p-3.5 rounded-xl bg-subtle space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{g.title}{!readOnly && <button type="button" onClick={() => setSetup({ type: 'goal', editing: g })} className="mr-2 text-xs text-sky-500">تعديل</button>}</span>
                    <span className="font-mono-num text-sky-500 font-bold">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-strong overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: g.color }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-num">
                    <span>
                      {formatCurrency(g.current, hidden)} / {formatCurrency(g.target, hidden)}
                    </span>
                    <span>الموعد: {g.dueDate}</span>
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {tab === 'debts' && <DebtBoard readOnly={readOnly} hidden={hidden} focused={focusDebt}
        add={() => setNewDebt(true)} pay={setPaying} />}

      {/* Add Income / Expense / Wallet Transfer Modal with Hierarchical Category Picker + Auto Priority */}
      {!readOnly && (showAddModal || editing || paying) && (
        <AddTransactionModal
          existing={editing}
          paying={paying}
          onRemove={editing ? () => setRemoving(editing) : undefined}
          linkedFee={editing && transactions.find(row => row.linkedTransferId === editing.id)}
          wallets={wallets}
          prefilled={prefilledCat}
          categoryPriorityOverrides={categoryPriorityOverrides}
          onClose={() => { setEditing(undefined); setShowAddModal(false); setPaying(undefined); }}
          onSave={(tx, fee) => {
            const problem = editing ? updateTransaction(editing.id, tx, fee ?? null) : addTransaction(tx, fee);
            if (problem) return problem;
            setEditing(undefined);
            setShowAddModal(false);
            setPaying(undefined);
          }}
        />
      )}

      {!readOnly && removing && <div className="fixed inset-0 z-[65] bg-slate-950/60 grid place-items-center p-4">
        <div role="alertdialog" aria-label="نقل المعاملة إلى السلة" className="max-w-md w-full rounded-2xl bg-surface p-5 space-y-4">
          <h2 className="font-bold">نقل المعاملة إلى السلة</h2>
          <p className="text-sm text-slate-500">هيتحدّث رصيد المحفظة، وتقدر تستعيد المعاملة من السلة.</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="px-3 py-2 rounded-lg bg-inset" onClick={() => setRemoving(undefined)}>إلغاء</button>
            <button type="button" className="px-3 py-2 rounded-lg bg-rose-700 text-white" onClick={() => { deleteTransaction(removing.id); setEditing(undefined); setRemoving(undefined); }}>نقل إلى السلة</button>
          </div>
        </div>
      </div>}

      {/* CSV Bank Statement Import Preview Modal */}
      {!readOnly && showCsvModal && (
        <CsvImportModal
          wallets={wallets}
          importKeys={new Set(transactions.flatMap(tx => tx.importKey ? [tx.importKey] : []))}
          onClose={() => setShowCsvModal(false)}
          onImport={(rows, walletId) => {
            for (const r of rows) {
              addTransaction({
                type: r.type,
                amount: r.amount,
                currency: wallets.find(wallet => wallet.id === walletId)?.currency ?? 'ج.م',
                category: r.suggestedCategory,
                walletId,
                importKey: r.id,
                date: r.date,
                time: '12:00',
                note: `مستورد CSV: ${r.description}`,
              });
            }
            setShowCsvModal(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Clean interactive SVG Donut Chart for the 3-tier Expense Priority Report
 * (Green = أساسي, Yellow = عادي, Red = ترفيهي).
 */
function PriorityDonutChart({
  tiers,
  totalExpense,
  hidden,
  selectedTier,
  onSelectTier,
}: {
  tiers: ReturnType<typeof computeExpensePriorityReport>['tiers'];
  totalExpense: number;
  hidden: boolean;
  selectedTier: 'all' | ExpensePriority;
  onSelectTier: (p: ExpensePriority) => void;
}) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  return (
    <div className="relative w-52 h-52 flex items-center justify-center">
      <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label="رسم دائري لتوزيع أولوية المصاريف">
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="22"
          className="text-slate-100 dark:text-slate-800"
        />
        {totalExpense > 0 &&
          tiers.map((tier) => {
            const fraction = tier.total / totalExpense;
            if (fraction <= 0) return null;
            const segLength = fraction * circumference;
            const dashOffset = -cumulativeOffset;
            cumulativeOffset += segLength;
            const meta = EXPENSE_PRIORITY_META[tier.priority];
            const isDimmed = selectedTier !== 'all' && selectedTier !== tier.priority;
            return (
              <circle
                key={tier.priority}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={meta.color}
                strokeWidth={selectedTier === tier.priority ? 26 : 22}
                strokeDasharray={`${Math.max(0, segLength - 2)} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
                onClick={() => onSelectTier(tier.priority)}
                className={`cursor-pointer transition-all ${isDimmed ? 'opacity-30' : 'opacity-100'}`}
              />
            );
          })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
        <span className="text-[11px] text-slate-500">إجمالي المصاريف</span>
        <span className="text-base font-bold font-mono-num text-slate-900 dark:text-white mt-0.5">
          {formatCurrency(totalExpense, hidden)}
        </span>
      </div>
    </div>
  );
}

function AddTransactionModal({
  existing,
  paying,
  linkedFee,
  wallets,
  prefilled,
  categoryPriorityOverrides,
  onClose,
  onSave,
  onRemove,
}: {
  existing?: TransactionItem;
  paying?: DebtItem;
  onRemove?: () => void;
  linkedFee?: TransactionItem;
  wallets: ReturnType<typeof useLifeOS>['wallets'];
  prefilled: PrefilledCategory | null;
  categoryPriorityOverrides: Record<string, ExpensePriority>;
  onClose: () => void;
  onSave: (tx: Parameters<ReturnType<typeof useLifeOS>['addTransaction']>[0], fee?: TransferFee) => string | undefined;
}) {
  const { debts, debtProfiles, transactions, settings } = useLifeOS();
  const initialType = existing?.type ?? (paying ? debtTransactionType(paying.direction) : prefilled?.type) ?? 'expense';
  const firstWallet = paying ? wallets.find(wallet => wallet.id === paying.walletId) ??
    wallets.find(wallet => !paying.currency || wallet.currency === paying.currency) : undefined;
  const initialPayment = paying && debtBalance(paying, transactions).installments[0];
  const initialCat = existing?.category ?? prefilled?.category ?? 'الغذاء';
  const initialSub = existing?.subCategory ?? prefilled?.subCategory;
  const initialDefaultPriority = getDefaultExpensePriority(
    initialCat,
    initialSub,
    categoryPriorityOverrides
  );

  const [feeAmount, setFeeAmount] = useState(linkedFee ? String(linkedFee.amount) : '');
  const [feeCategory, setFeeCategory] = useState<TransferFee['category']>(linkedFee?.category === 'رسوم سحب' ? 'رسوم سحب' : 'رسوم تحويل');
  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState(existing ? String(existing.amount) : initialPayment ? String(initialPayment.amountCents / 100) : '');
  const [date, setDate] = useState(existing?.date ?? TODAY_ISO);
  const [time, setTime] = useState(() => existing?.time ?? new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  const [recurrence, setRecurrence] = useState<NonNullable<TransactionItem['recurrence']>>(existing?.recurrence ?? 'none');
  const [priorityExplicit, setPriorityExplicit] = useState(Boolean(existing?.priority));
  const [walletId, setWalletId] = useState(existing?.walletId ?? firstWallet?.id ?? wallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState(existing?.toWalletId ?? wallets[3]?.id ?? wallets[1]?.id ?? '');
  const [category, setCategory] = useState(initialCat);
  const [subCategory, setSubCategory] = useState<string | undefined>(initialSub);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerGroup, setPickerGroup] = useState<FinanceCategoryGroup>(
    (existing?.type ?? prefilled?.type) === 'income' ? 'income' : 'expense'
  );
  const [pickerSearch, setPickerSearch] = useState('');
  const [note, setNote] = useState(existing?.note ?? '');
  const [priority, setPriority] = useState<ExpensePriority>(existing?.priority ?? initialDefaultPriority);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [counterparty, setCounterparty] = useState(existing?.counterparty ?? '');
  const [splitNote, setSplitNote] = useState(existing?.splitNote ?? '');
  const [error, setError] = useState<string | null>(null);

  const [debtId, setDebtId] = useState(existing?.debtId ?? paying?.id ?? '');
  const debtKey = (debt: DebtItem) => debt.profileId ?? debt.person;
  const [debtorId, setDebtorId] = useState(() => {
    const debt = paying ?? debts.find(row => row.id === existing?.debtId);
    return debt ? debtKey(debt) : '';
  });
  const [spread, setSpread] = useState(existing?.debtSpread ?? !existing);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const selectedWallet = wallets.find(wallet => wallet.id === walletId);
  const availablePlans = debts.filter(debt => debtTransactionType(debt.direction) === type &&
    (!debt.currency || debt.currency === selectedWallet?.currency) &&
    (debt.id === existing?.debtId || debtBalance(debt, transactions).remainingCents > 0));
  const peopleWithPlans = [...new Map(availablePlans.map(debt => [debtKey(debt), debtProfiles.find(profile => profile.id === debt.profileId)?.name ?? debt.person]))];
  const selectedDebt = debts.find(debt => debt.id === debtId);
  const beforePayment = selectedDebt ? debtBalance(selectedDebt, transactions.filter(tx => tx.id !== existing?.id)) : undefined;
  const debtCategory = type === 'income' ? 'استلام ديون و أقساط' : 'دفع ديون و أقساط';
  const showSpread = Boolean(beforePayment && beforePayment.installments.length > 1 &&
    moneyCents(parseTransactionAmount(amount)) > beforePayment.installments[0].amountCents);

  function choosePlan(id: string) {
    setDebtId(id);
    setError(null);
    const plan = debts.find(debt => debt.id === id);
    const next = plan && debtBalance(plan, transactions).installments[0];
    if (next && !amount) setAmount(String(next.amountCents / 100));
  }

  const currentDefaultPriority = useMemo(
    () => getDefaultExpensePriority(category, subCategory, categoryPriorityOverrides),
    [category, subCategory, categoryPriorityOverrides]
  );

  const selectedVisual = useMemo(
    () => findFinanceCategoryVisual(category, subCategory, type === 'income' ? 'income' : 'expense'),
    [category, subCategory, type]
  );

  const pickerNodes = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return FINANCE_CATEGORIES.filter((c) => c.group === pickerGroup)
      .map((parent) => {
        if (!q) return parent;
        const parentMatches =
          parent.name.toLowerCase().includes(q) || (parent.subtitle?.toLowerCase().includes(q) ?? false);
        const matchingChildren = (parent.children ?? []).filter((ch) => ch.name.toLowerCase().includes(q));
        if (parentMatches) return parent;
        if (matchingChildren.length > 0) return { ...parent, children: matchingChildren };
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [pickerGroup, pickerSearch]);

  const selectCategoryAndAutoPriority = (
    nextCategory: string,
    nextSub: string | undefined,
    group: FinanceCategoryGroup
  ) => {
    setCategory(nextCategory);
    setSubCategory(nextSub);
    if (group === 'income') {
      setType('income');
    } else {
      setType('expense');
      setPriorityExplicit(false);
      setPriority(getDefaultExpensePriority(nextCategory, nextSub, categoryPriorityOverrides));
    }
    setPickerOpen(false);
  };

  const handleTypeChange = (nextType: TransactionType) => {
    if (nextType !== type) { setDebtorId(''); setDebtId(''); }
    setType(nextType);
    setError(null);
    if (nextType === 'income') {
      setPickerGroup('income');
      setCategory('الراتب');
      setSubCategory(undefined);
    } else if (nextType === 'expense') {
      setPickerGroup('expense');
      setCategory('الغذاء');
      setSubCategory(undefined);
      setPriority(getDefaultExpensePriority('الغذاء', undefined, categoryPriorityOverrides));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !time) { setError('اختَر تاريخ المعاملة ووقتها.'); return; }
    const numAmount = parseTransactionAmount(amount);
    if (!wallets.some(wallet => wallet.id === walletId) || type === 'transfer' && !wallets.some(wallet => wallet.id === toWalletId)) {
      setError('اختَر المحفظة من المحافظ المتاحة.'); return;
    }
    const err = validateTransactionInput({
      type,
      amount: numAmount,
      walletId,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
    });
    if (err) {
      setError(err);
      return;
    }
    const fee = type === 'transfer' && feeAmount.trim() ? parseTransactionAmount(feeAmount) : 0;
    if (!Number.isFinite(fee) || fee < 0) { setError('اكتب الرسوم برقم صحيح حتى خانتين عشريتين.'); return; }
    if (debtorId && !debtId) { setError('اختَر خطة السداد أو اختَر معاملة عادية.'); return; }
    const problem = onSave({
      type,
      amount: numAmount,
      currency: wallets.find(wallet => wallet.id === walletId)?.currency ?? 'ج.م',
      category: type === 'transfer' ? 'تحويل رصيد' : debtId ? debtCategory : category,
      subCategory: type === 'transfer' || debtId ? undefined : subCategory || undefined,
      debtId: type !== 'transfer' ? debtId || undefined : undefined,
      debtSpread: type !== 'transfer' && debtId && spread && showSpread ? true : undefined,
      walletId,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
      date,
      time,
      note,
      recurrence: type === 'transfer' || debtId ? 'none' : recurrence,
      priority: type === 'expense' ? debtId ? 'essential' : priorityExplicit ? priority : undefined : undefined,
      counterparty: selectedDebt?.person ?? (counterparty || undefined),
      splitNote: splitNote || undefined,
    }, fee > 0 ? { amount: fee, category: feeCategory } : undefined);
    if (problem) setError(problem);
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={existing ? "تعديل معاملة مالية" : "إضافة معاملة مالية أو تحويل"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">{existing ? "تعديل المعاملة" : "تسجيل معاملة سريعة"}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Income / Expense / Transfer Segmented Picker */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted">
          {([
            ['expense', 'مصروف'],
            ['income', 'دخل'],
            ['transfer', 'تحويل بين محافظ'],
          ] as [TransactionType, string][]).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              className={`py-2 rounded-lg text-xs font-semibold ${
                type === t ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500">المبلغ (ج.م)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              className="w-full h-10 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 font-mono-num text-sm outline-none focus:border-sky-500"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">{type === 'transfer' ? 'من محفظة' : 'المحفظة'}</span>
            <ThemedSelect aria-label={type === 'transfer' ? 'من محفظة' : 'المحفظة'}
              value={walletId}
              onValueChange={setWalletId}
              className="w-full h-10 px-2.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </ThemedSelect>
          </label>

          {type !== 'transfer' && <fieldset className="sm:col-span-2 space-y-2 rounded-xl bg-subtle p-3">
            <legend className="px-1 font-semibold">ربط بدفعة دين</legend>
            <div className="flex flex-wrap gap-2">
              <ThemedSelect aria-label="الشخص في معاملة الدين" className="min-w-36 flex-1" value={debtorId} onValueChange={id => {
                setDebtorId(id);
                const plans = availablePlans.filter(debt => debtKey(debt) === id);
                choosePlan(plans.length === 1 ? plans[0].id : '');
              }}>
                <option value="">معاملة عادية</option>
                {peopleWithPlans.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </ThemedSelect>
              <button type="button" className="rounded-xl bg-raised px-3 py-2" onClick={() => setNewPlanOpen(true)}>إضافة خطة دين</button>
            </div>
            {debtorId && <ThemedSelect aria-label="خطة السداد للمعاملة" className={financeField} value={debtId} onValueChange={choosePlan}>
              <option value="">اختَر خطة السداد</option>
              {availablePlans.filter(debt => debtKey(debt) === debtorId).map(debt => <option key={debt.id} value={debt.id}>{debt.title}</option>)}
            </ThemedSelect>}
            {beforePayment && <p className="text-slate-500">المتبقي قبل الدفعة {formatCurrency(beforePayment.remainingCents / 100, settings.privacyHidden, selectedDebt?.currency)}</p>}
            {debtId && !selectedDebt && <button type="button" className="text-amber-600 dark:text-amber-400" onClick={() => choosePlan('')}>الخطة الأصلية غير متاحة. فك الربط</button>}
            {showSpread && <label className="flex items-center gap-2"><input type="checkbox" checked={spread} onChange={event => setSpread(event.target.checked)} />
              وزّع المبلغ المتبقي بالتساوي على الشهور بعد القسط الحالي</label>}
          </fieldset>}
          {type === 'transfer' ? (
            <>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-500">إلى محفظة</span>
              <ThemedSelect aria-label="إلى محفظة"
                value={toWalletId}
                onValueChange={setToWalletId}
                className="w-full h-10 px-2.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </ThemedSelect>
            </label>
            <div className="sm:col-span-2 grid grid-cols-2 gap-2">
              <label className="space-y-1">نوع الرسوم
                <ThemedSelect aria-label="نوع الرسوم" className="block w-full p-2 rounded-lg bg-inset" value={feeCategory} onValueChange={selectedValue => setFeeCategory(selectedValue as TransferFee['category'])}>
                  <option>رسوم تحويل</option><option>رسوم سحب</option>
                </ThemedSelect>
              </label>
              <label className="space-y-1">الرسوم (اختياري)
                <input className="block w-full p-2 rounded-lg bg-inset" value={feeAmount} inputMode="decimal" onChange={event => setFeeAmount(event.target.value)} placeholder="٠٫٠٠" />
              </label>
            </div>
            </>
          ) : !debtId && (
            <div className="sm:col-span-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">القسم (رئيسي أو فرعي)</span>
                {subCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubCategory(undefined);
                      if (type === 'expense') {
                        setPriority(
                          getDefaultExpensePriority(category, undefined, categoryPriorityOverrides)
                        );
                      }
                    }}
                    className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    استخدام الرئيسي فقط («{category}»)
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPickerOpen((v) => !v)}
                className="w-full p-2.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 hover:border-sky-500 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FinanceCategoryBadge {...selectedVisual} size="sm" />
                  <div className="text-right min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {category}
                      {subCategory ? ` ← ${subCategory}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {subCategory ? 'تصنيف رئيسي + فرعي' : 'تصنيف رئيسي فقط (بدون فرعي)'}
                    </div>
                  </div>
                </div>
                {pickerOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {/* Interactive Masarif Category Picker Tree */}
              {pickerOpen && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-surface dark:bg-subtle overflow-hidden">
                  <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-muted dark:bg-surface">
                      {([
                        ['income', 'الدخل'],
                        ['expense', 'المصروف'],
                        ['debt', 'الديون'],
                      ] as [FinanceCategoryGroup, string][]).map(([g, lbl]) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setPickerGroup(g)}
                          className={`py-1 rounded-md text-[11px] font-bold ${
                            pickerGroup === g ? 'bg-emerald-600 text-white' : 'text-slate-500'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="ابحث عن قسم رئيسي أو فرعي..."
                        className="w-full h-8 pr-8 pl-2.5 rounded-lg bg-subtle dark:bg-canvas border border-slate-200 dark:border-slate-700 text-xs outline-none"
                      />
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                    {pickerNodes.map((parent) => {
                      const isParentSelected = category === parent.name && !subCategory;
                      const parentDefPrio = getDefaultExpensePriority(
                        parent.name,
                        undefined,
                        categoryPriorityOverrides
                      );
                      return (
                        <div key={parent.id}>
                          <button
                            type="button"
                            onClick={() => selectCategoryAndAutoPriority(parent.name, undefined, parent.group)}
                            className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-right transition-colors ${
                              isParentSelected
                                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'hover:bg-subtle dark:hover:bg-raised'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FinanceCategoryBadge
                                iconName={parent.iconName}
                                bgFrom={parent.bgFrom}
                                bgTo={parent.bgTo}
                                iconColor={parent.iconColor}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate flex items-center gap-1.5">
                                  <span>{parent.name}</span>
                                  {parent.group === 'expense' && (
                                    <ExpensePriorityEmoji priority={parentDefPrio} size="xs" />
                                  )}
                                </div>
                                {parent.subtitle && (
                                  <div className="text-[10px] text-slate-400 truncate">{parent.subtitle}</div>
                                )}
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0 flex items-center gap-1">
                              {isParentSelected ? <Check className="w-3.5 h-3.5 text-sky-500" /> : 'اختيار الرئيسي'}
                            </span>
                          </button>

                          {parent.children && parent.children.length > 0 && (
                            <div className="bg-subtle/60 dark:bg-canvas divide-y divide-slate-100 dark:divide-slate-800/50">
                              {parent.children.map((sub) => {
                                const isSubSelected = category === parent.name && subCategory === sub.name;
                                const subDefPrio = getDefaultExpensePriority(
                                  parent.name,
                                  sub.name,
                                  categoryPriorityOverrides
                                );
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() => selectCategoryAndAutoPriority(parent.name, sub.name, parent.group)}
                                    className={`w-full pr-9 pl-3 py-1.5 flex items-center justify-between gap-2 text-right transition-colors ${
                                      isSubSelected
                                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                        : 'hover:bg-muted dark:hover:bg-raised'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2">
                                      <FinanceCategoryBadge
                                        iconName={sub.iconName}
                                        bgFrom={sub.bgFrom}
                                        bgTo={sub.bgTo}
                                        iconColor={sub.iconColor}
                                        size="xs"
                                      />
                                      <span className="text-xs font-medium">{sub.name}</span>
                                      {parent.group === 'expense' && (
                                        <ExpensePriorityEmoji priority={subDefPrio} size="xs" />
                                      )}
                                    </div>
                                    {isSubSelected && <Check className="w-3.5 h-3.5 text-sky-500" />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Front-and-Center 3-Tier Expense Priority Selector (أساسي أخضر / عادي أصفر / ترفيهي أحمر) */}
          {type === 'expense' && !debtId && (
            <div className="sm:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-semibold">تصنيف أهمية المصروف</span>
                <span className="text-[11px] text-slate-400">
                  الافتراضي للقسم: {EXPENSE_PRIORITY_META[currentDefaultPriority].label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {EXPENSE_PRIORITY_LIST.map((m) => {
                  const active = priority === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => { setPriority(m.id); setPriorityExplicit(true); }}
                      aria-pressed={active}
                      className={`py-2.5 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-all ${
                        active
                          ? m.activeButtonClass
                          : 'bg-inset border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <ExpensePriorityEmoji priority={m.id} size="md" />
                      <span className="text-xs font-bold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="space-y-1 sm:col-span-2">
            <span className="text-slate-500">ملاحظة</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="وصف مختصر للمعاملة..."
              className="w-full h-10 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700"
            />
          </label>
        </div>

        {/* Expandable Advanced Details (Counterparty, Split) */}
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-xs font-medium text-sky-600 dark:text-sky-400 flex items-center gap-1"
        >
          {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>تفاصيل إضافية (الطرف، التقسيم)</span>
        </button>

        {showAdvanced && (
          <div className="p-3.5 rounded-xl bg-subtle space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <input
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="الطرف / المتجر"
                className="h-9 px-2.5 rounded-lg bg-surface border border-slate-200 dark:border-slate-700"
              />
              <input
                value={splitNote}
                onChange={(e) => setSplitNote(e.target.value)}
                placeholder="تقسيم المعاملة (مثال: نصفها مع عمر)"
                className="h-9 px-2.5 rounded-lg bg-surface border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        )}

        {error && <p className="text-xs text-rose-500">{error}</p>}

        <div className="grid grid-cols-2 gap-2 text-xs">
          <label>التاريخ<DateField aria-label="تاريخ المعاملة" required value={date} onValueChange={setDate}
            className="w-full p-2 rounded-lg border dark:border-slate-700 dark:bg-inset" /></label>
          <label>الوقت<TimeField aria-label="وقت المعاملة" required value={time} onValueChange={setTime}
            className="w-full p-2 rounded-lg border dark:border-slate-700 dark:bg-inset" /></label>
          {type !== 'transfer' && !debtId && <label className="col-span-2">التكرار<ThemedSelect aria-label="تكرار المعاملة" value={recurrence} onValueChange={selectedValue => setRecurrence(selectedValue as typeof recurrence)}
            className="w-full p-2 rounded-lg border dark:border-slate-700 dark:bg-inset">
            <option value="none">بدون</option><option value="weekly">أسبوعيًا</option><option value="monthly">شهريًا</option>
          </ThemedSelect></label>}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {onRemove && <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-rose-500 hover:bg-rose-500/10"><Trash2 className="size-4" />نقل للسلة</button>}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            حفظ المعاملة
          </button>
        </div>
      </form>
    </div>
    {newPlanOpen && <DebtEditor direction={type === 'income' ? 'owed_to_me' : 'i_owe'} close={() => setNewPlanOpen(false)}
      onSaved={(id, plan) => {
        setDebtId(id);
        setDebtorId(debtKey(plan));
        if (plan.walletId) setWalletId(plan.walletId);
        if (!amount && plan.paymentPlan?.[0]) setAmount(String(plan.paymentPlan[0].amountCents / 100));
      }} />}
    </>
  );
}

function CsvImportModal({ onClose, onImport, wallets, importKeys }: {
  onClose: () => void;
  onImport: (rows: BankRow[], walletId: string) => void;
  wallets: ReturnType<typeof useLifeOS>['wallets'];
  importKeys: Set<string>;
}) {
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [rows, setRows] = useState<BankRow[]>([]);
  const [feedback, setFeedback] = useState('');


  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="معاينة استيراد كشف CSV وتصحيح المعاملات"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">معاينة استيراد كشف حساب CSV</h2>
            <p className="text-xs text-slate-500">راجع التصنيف المقترح وصحّح أي معاملة قبل الاستيراد</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <ThemedSelect aria-label="محفظة الاستيراد" value={walletId} onValueChange={selectedValue => { setWalletId(selectedValue); setRows([]); }}
            className="rounded-xl border dark:border-slate-700 dark:bg-inset p-2">
            <option value="">اختر محفظة</option>{wallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
          </ThemedSelect>
          <input aria-label="كشف CSV" type="file" disabled={!walletId} accept=".csv,.tsv,text/csv" onChange={event => {
            const file = event.target.files?.[0];
            if (!file) return;
            void file.text().then(text => {
              const parsed = bankRows(text, walletId, importKeys);
              setRows(parsed);
              setFeedback(parsed.length ? '' : 'لا توجد معاملات جديدة في الملف.');
            }).catch(error => { setRows([]); setFeedback(error.message); });
            event.currentTarget.value = '';
          }} />
        </div>
        <p className="text-xs text-slate-500">الأعمدة المطلوبة date وdescription وamount. يُستخدم id أو reference عند توفره.</p>
        {feedback && <p role="status" className="text-xs text-amber-500">{feedback}</p>}
        <div className="space-y-2">
          {rows.map((r) => (
            <div
              key={r.id}
              className="p-3 rounded-xl bg-subtle border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={r.selected}
                  onChange={() =>
                    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, selected: !x.selected } : x)))
                  }
                  className="accent-sky-600"
                />
                <div>
                  <div className="font-mono font-semibold">{r.description}</div>
                  <div className="text-slate-500 font-mono-num">
                    {r.date} · {r.amount} ج.م
                  </div>
                </div>
              </label>
              <ThemedSelect aria-label={`قسم معاملة ${r.date}`}
                value={r.suggestedCategory}
                onValueChange={selectedValue => setRows((prev) =>
                    prev.map((x) => (x.id === r.id ? { ...x, suggestedCategory: selectedValue } : x))
                  )}
                className="h-8 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700"
              >
                {FINANCE_CATEGORIES.filter(category => category.group === r.type).map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </ThemedSelect>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={!rows.some(row => row.selected) || !walletId}
            onClick={() => onImport(rows.filter((r) => r.selected), walletId)}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            استيراد {rows.filter((r) => r.selected).length} معاملات
          </button>
        </div>
      </div>
    </div>
  );
}
