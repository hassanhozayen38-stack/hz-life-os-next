import { useMemo } from 'react';
import { FolderTree } from 'lucide-react';
import { FinanceCategoryBadge, findFinanceCategoryVisual } from '../data/financeCategories';
import type { TransactionItem } from '../types/lifeos';
import { computeExpenseCategoryReport } from '../utils/expenseCategoryReport';
import { formatCurrency } from '../utils/lifeOsLogic';

export function ExpenseCategoryReport({ transactions, hidden }: { transactions: TransactionItem[]; hidden: boolean }) {
  const reports = useMemo(() => computeExpenseCategoryReport(transactions), [transactions]);

  return <section aria-labelledby="expense-category-heading" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 sm:p-5 space-y-4">
    <h2 id="expense-category-heading" className="flex items-center gap-2 font-bold">
      <FolderTree className="size-5 text-sky-500" aria-hidden="true" /> المصروفات حسب الأقسام
    </h2>
    {reports.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">مفيش مصروفات في الفترة المحددة.</p>}
    {reports.map(({ currency, total, categories }) => <div key={currency} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl bg-raised px-3 py-2.5">
        <h3 className="text-sm font-semibold">إجمالي مصروفات الفترة{reports.length > 1 && ` (${currency})`}</h3>
        <bdi className="shrink-0 font-mono-num font-bold">{formatCurrency(total, hidden, currency)}</bdi>
      </div>
      <ul className="space-y-2" role="list">
        {categories.map(({ category, amount, subcategories }) => <li key={category} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <FinanceCategoryBadge {...findFinanceCategoryVisual(category, undefined, 'expense')} size="sm" />
              <span className="break-words text-sm font-bold min-w-0">{category}</span>
            </div>
            <bdi className="shrink-0 text-sm font-mono-num font-bold">{formatCurrency(amount, hidden, currency)}</bdi>
          </div>
          {subcategories.some(({ subcategory }) => subcategory) && <ul role="list" className="mt-2 ms-3 ps-3 space-y-1 border-s border-slate-200 dark:border-slate-700">
            {subcategories.map(({ subcategory, amount: subtotal }) => <li key={subcategory ?? ''} className="flex items-center justify-between gap-2 rounded-lg bg-raised px-2.5 py-2 text-xs">
              <span className="flex items-center gap-2 min-w-0">
                {subcategory && <FinanceCategoryBadge {...findFinanceCategoryVisual(category, subcategory, 'expense')} size="xs" />}
                <span className="min-w-0 break-words">{subcategory ?? 'بدون قسم فرعي'}</span>
              </span>
              <bdi className="shrink-0 font-mono-num font-semibold">{formatCurrency(subtotal, hidden, currency)}</bdi>
            </li>)}
          </ul>}
        </li>)}
      </ul>
    </div>)}
  </section>;
}
