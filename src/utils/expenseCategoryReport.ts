import type { TransactionItem } from '../types/lifeos';

interface CategoryBucket {
  cents: number;
  subcategories: Map<string | undefined, number>;
}

export function computeExpenseCategoryReport(transactions: readonly TransactionItem[]) {
  const currencies = new Map<string, Map<string, CategoryBucket>>();

  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || transaction.deletedAt) continue;

    const currencyCode = transaction.currency?.trim();
    const currency = !currencyCode || currencyCode.toUpperCase() === 'EGP' ? 'ج.م' : currencyCode;
    const category = transaction.category?.trim() || 'بدون قسم';
    const subcategory = transaction.subCategory?.trim() || undefined;
    const cents = Math.round(transaction.amount * 100);

    let categories = currencies.get(currency);
    if (!categories) {
      categories = new Map();
      currencies.set(currency, categories);
    }
    let bucket = categories.get(category);
    if (!bucket) {
      bucket = { cents: 0, subcategories: new Map() };
      categories.set(category, bucket);
    }
    bucket.cents += cents;
    bucket.subcategories.set(subcategory, (bucket.subcategories.get(subcategory) ?? 0) + cents);
  }

  return Array.from(currencies, ([currency, categories]) => ({
    currency,
    total: Array.from(categories.values()).reduce((sum, bucket) => sum + bucket.cents, 0) / 100,
    categories: Array.from(categories, ([category, { cents, subcategories }]) => ({
      category,
      amount: cents / 100,
      subcategories: Array.from(subcategories, ([subcategory, subtotal]) => ({
        subcategory,
        amount: subtotal / 100,
      })).sort((a, b) => b.amount - a.amount),
    })).sort((a, b) => b.amount - a.amount),
  }));
}
