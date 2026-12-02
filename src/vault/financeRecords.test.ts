import assert from 'node:assert/strict';
import test from 'node:test';
import type { TransactionItem, WalletItem } from '../types/lifeos';
import { accruedTransactions, activeTransactions, saveTransactionRecord, transferRecords } from './financeRecords';
import { MarkdownVault, trashedRecord } from './vault';
import { walletBalances } from './widgetActions';

const base: TransactionItem = {
  id: 'transaction', type: 'expense', date: '2026-12-02', time: '09:00', amount: 12.34, walletId: 'cash', currency: 'EGP', category: 'الغذاء', note: '',
};
const cash: WalletItem = {
  id: 'cash', name: 'Cash', kind: 'cash', balance: 100, currency: 'EGP', color: '#fff', iconName: 'Banknote', includeInTotal: true,
};

test('latest transactions sort by date and time even when Drive returns older records first', () => {
  const rows = [
    ...Array.from({ length: 7 }, (_, index) => ({ ...base, id: 'old-' + index, date: '2026-12-01', time: '23:59' })),
    { ...base, id: 'morning' }, { ...base, id: 'noon', time: '12:45' },
    { ...base, id: 'trashed', time: '23:55', deletedAt: '2026-12-02' },
  ];
  assert.deepEqual(activeTransactions(rows).slice(0, 2).map(row => row.id), ['noon', 'morning']);
});

test('transfer and optional fee remain adjacent and can be edited, trashed and restored with piasters', () => {
  const vault = new MarkdownVault('finance', false);
  vault.update('wallets', [cash, { ...cash, id: 'bank', balance: 0, openingBalance: 0 }], []);
  const transfer: TransactionItem = { ...base, id: 'move', amount: 30, type: 'transfer', category: 'تحويل رصيد', toWalletId: 'bank' };
  const pair = transferRecords([], transfer, { amount: 2.85, category: 'رسوم سحب' });
  saveTransactionRecord(vault, transfer, pair.slice(1));
  const rows = () => vault.read<TransactionItem>('transactions', []);
  const balances = () => walletBalances(vault.read<WalletItem>('wallets', []), rows()).map(wallet => wallet.balance);
  assert.deepEqual(activeTransactions(rows()).map(row => row.category), ['تحويل رصيد', 'رسوم سحب']);
  assert.deepEqual(balances(), [67.15, 30]);
  const amended = { ...transfer, amount: 29.10 };
  saveTransactionRecord(vault, amended, transferRecords(rows(), amended, { amount: 1.19, category: 'رسوم تحويل' }).slice(1));
  assert.deepEqual(balances(), [69.71, 29.10]);
  const deleted = rows().map(row => ({ ...row, deletedAt: '2026-12-02' }));
  saveTransactionRecord(vault, deleted[0], deleted.slice(1));
  assert.deepEqual(balances(), [100, 0]);
  assert.ok(vault.getSnapshot().files.filter(file => trashedRecord(file)).length === 2);
  const restored = deleted.map(row => ({ ...row, deletedAt: undefined }));
  saveTransactionRecord(vault, restored[0], restored.slice(1));
  assert.deepEqual(balances(), [69.71, 29.10]);
});

test('purging a deleted recurring occurrence does not recreate it', () => {
  const vault = new MarkdownVault('finance-repeat', false);
  const source: TransactionItem = { ...base, date: '2026-11-25', recurrence: 'weekly' };
  saveTransactionRecord(vault, source);
  const [occurrence] = accruedTransactions([source], '2026-12-02');
  saveTransactionRecord(vault, occurrence);
  saveTransactionRecord(vault, { ...occurrence, deletedAt: '2026-12-02' });
  const sourceAfterDelete = vault.read<TransactionItem>('transactions', []).find(entry => entry.id === source.id)!;
  assert.equal(accruedTransactions([sourceAfterDelete], '2026-12-02').length, 0);
});
