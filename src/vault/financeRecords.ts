import type { TransactionItem, WalletItem } from '../types/lifeos';
import { applyWalletTransaction, nextOccurrence } from '../utils/lifeOsLogic';
import type { MarkdownVault } from './vault';

export function activeTransactions(records: TransactionItem[]) {
  return records.filter(record => !record.deletedAt).sort((a, b) =>
    b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '') ||
    (b.createdAt ?? '').localeCompare(a.createdAt ?? '') ||
    (b.linkedTransferId ?? b.id).localeCompare(a.linkedTransferId ?? a.id) ||
    Number(Boolean(a.linkedTransferId)) - Number(Boolean(b.linkedTransferId)) || b.id.localeCompare(a.id));
}

export function accruedTransactions(records: TransactionItem[], today: string) {
  const existing = new Set(records.map(item => item.id));
  return activeTransactions(records).flatMap(entry => {
    const repeat = entry.recurrence;
    if (!repeat || repeat === 'none' || entry.debtId) return [];
    const accrued: TransactionItem[] = [];
    let date = nextOccurrence(entry.date, repeat);
    for (let count = 0; date <= today && count < 200; count++, date = nextOccurrence(date, repeat)) {
      const id = occurrenceId(entry.id, date);
      if (!existing.has(id) && !entry.excludedDates?.includes(date)) {
        accrued.push({ ...entry, id, date, recurrence: 'none', importKey: undefined, excludedDates: undefined });
      }
    }
    return accrued;
  });
}

const occurrenceId = (id: string, date: string) => 'rec-' + id.slice(0, 90) + '-' + date;

export interface TransferFee { amount: number; category: 'رسوم تحويل' | 'رسوم سحب' }

export function transferRecords(current: TransactionItem[], transfer: TransactionItem, fee?: TransferFee) {
  const linked = current.find(row => row.linkedTransferId === transfer.id && !row.deletedAt);
  if (!fee || transfer.type !== 'transfer') return linked
    ? [transfer, { ...linked, deletedAt: new Date().toISOString() }] : [transfer];
  const { id, walletId, date, time, currency, createdAt } = transfer;
  return [transfer, {
    id: linked?.id ?? (id + '-fee').slice(0, 120), type: 'expense' as const, category: fee.category, amount: fee.amount,
    linkedTransferId: id, priority: linked?.priority ?? 'essential' as const, date, time, currency, walletId, createdAt, note: linked?.note ?? '',
  }];
}

export function saveTransactionRecord(vault: MarkdownVault, next: TransactionItem, linked: TransactionItem[] = []) {
  const records = vault.read<TransactionItem>('transactions', []);
  const changes = [next, ...linked];
  const changed = new Map(changes.map(row => [row.id, row]));
  if (next.importKey && records.some(item => item.id !== next.id && item.importKey === next.importKey)) return false;
  const previous = records.filter(item => changed.has(item.id));
  vault.batch(editor => {
    editor.update<TransactionItem>('transactions', rows => {
      const exclusions = changes.filter(row => row.deletedAt && row.id.startsWith('rec-'));
      const updated = rows.map(entry => {
        if (changed.has(entry.id)) return changed.get(entry.id)!;
        const exclude = exclusions.map(row => row.id.slice(-10)).filter(date => exclusions.some(row => row.id === occurrenceId(entry.id, date)) && !entry.excludedDates?.includes(date));
        return exclude.length ? { ...entry, excludedDates: [...(entry.excludedDates ?? []), ...exclude] } : entry;
      });
      return [...changes.filter(row => !previous.some(old => old.id === row.id)), ...updated];
    }, []);
    editor.update<WalletItem>('wallets', rows => {
      const legacy = rows.filter(wallet => wallet.openingBalance === undefined);
      if (!legacy.length) return rows;
      let cents = legacy.map(wallet => ({ ...wallet, balance: Math.round(wallet.balance * 100) }));
      for (const row of previous) if (!row.deletedAt) cents = applyWalletTransaction(cents, { ...row, amount: -Math.round(row.amount * 100) });
      for (const row of changes) if (!row.deletedAt) cents = applyWalletTransaction(cents, { ...row, amount: Math.round(row.amount * 100) });
      const balances = new Map(cents.map(wallet => [wallet.id, wallet.balance / 100]));
      return rows.map(wallet => balances.has(wallet.id) && wallet.balance !== balances.get(wallet.id)
        ? { ...wallet, balance: balances.get(wallet.id)! } : wallet);
    }, []);
  });
  return true;
}
