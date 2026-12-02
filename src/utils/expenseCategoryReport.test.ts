import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TransactionItem } from '../types/lifeos';
import { computeExpenseCategoryReport } from './expenseCategoryReport';

function transaction(amount: number, fields: Partial<TransactionItem> = {}): TransactionItem {
  return { id: 'test', amount, type: 'expense', currency: 'ج.م', category: 'الغذاء', walletId: 'cash', date: '2026-12-02', time: '12:00', note: '', ...fields };
}

test('ranks parent categories and their children and accounts for money spent directly under a parent', () => {
  const [report] = computeExpenseCategoryReport([
    transaction(0.10, { subCategory: 'المطاعم' }),
    transaction(8, { category: 'المواصلات' }),
    transaction(10.20, { subCategory: 'المطاعم', currency: 'EGP' }),
    transaction(16, { subCategory: 'المقاهي' }),
    transaction(2.12),
  ]);
  assert.equal(report.total, 36.42);
  assert.deepEqual(report.categories, [
    { category: 'الغذاء', amount: 28.42, subcategories: [
      { subcategory: 'المقاهي', amount: 16 },
      { subcategory: 'المطاعم', amount: 10.30 },
      { subcategory: undefined, amount: 2.12 },
    ] },
    { category: 'المواصلات', amount: 8, subcategories: [{ subcategory: undefined, amount: 8 }] },
  ]);
});

test('counts transfer fees as expenses, keeps currencies separate, and leaves out transfers, income and trash', () => {
  const rows = [
    transaction(100, { type: 'income' }),
    transaction(25, { type: 'transfer' }),
    transaction(12, { deletedAt: '2026-12-02' }),
  ];
  assert.deepEqual(computeExpenseCategoryReport(rows), []);
  const reports = computeExpenseCategoryReport([
    ...rows,
    transaction(1.25, { category: 'رسوم تحويل', linkedTransferId: 'transfer' }),
    transaction(8, { currency: 'USD' }),
  ]);
  assert.deepEqual(reports.map(({ currency, total, categories }) => [currency, total, categories[0].category]), [
    ['ج.م', 1.25, 'رسوم تحويل'], ['USD', 8, 'الغذاء'],
  ]);
});
