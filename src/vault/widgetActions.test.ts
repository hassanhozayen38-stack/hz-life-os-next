import assert from 'node:assert/strict';
import test from 'node:test';
import type { FlashcardItem, HabitItem, PersonItem, TaskItem, TransactionItem, WalletItem } from '../types/lifeos';
import { todayIso } from '../utils/lifeOsLogic';
import { MarkdownVault } from './vault';
import { applyWidgetAction, getWidgetTimer, walletBalances, type WidgetAction } from './widgetActions';

const at = Date.now();
const today = todayIso(new Date(at));

const send = (vault: MarkdownVault, kind: WidgetAction['kind'], item: string, data?: WidgetAction['data']) =>
  applyWidgetAction(vault, { uid: kind + '-example', kind, item, at, data });

test('launcher actions persist same-day records without reopening tasks or replaying contacts and reviews', () => {
  const vault = new MarkdownVault('test-widgets', false);
  vault.update<TaskItem>('tasks', [{
    id: 'test-task', title: 'Repeat', description: '', status: 'todo', priority: 'none', dueDate: today, createdAt: today,
    recurrence: 'daily', subtasks: [{ id: 'item', title: 'Subtask', done: true }], tags: [], attachments: [],
  }], []);
  vault.update<HabitItem>('habits', [{
    id: 'test-habit', title: 'Reading', iconName: 'Book', color: '#fff', type: 'quantity', target: 12, schedule: 'daily', logs: {},
  }], []);
  vault.update<PersonItem>('people', [{
    id: 'test-person', name: 'A', relation: 'عمل', color: '#fff', lastContactDate: '2000-01-01', nextFollowUpDate: today, logs: [],
  }], []);
  vault.update<FlashcardItem>('flashcards', [{
    id: 'test-card', deck: 'test', cardType: 'concept', front: 'Question', back: 'Answer',
    easeFactor: 2.5, intervalDays: 1, repetitions: 0, dueDate: today,
  }], []);
  for (let retry = 0; retry < 2; retry++) {
    send(vault, 'tasks', 'test-task');
    send(vault, 'habits', 'test-habit');
    send(vault, 'relationships', 'test-person');
    send(vault, 'knowledge', 'test-card');
    send(vault, 'focus', 'start');
  }
  const tasks = vault.read<TaskItem>('tasks', []);
  assert.deepEqual(tasks.map(task => task.status), ['todo', 'done']);
  assert.equal(tasks[0].subtasks[0].done, false);
  assert.equal(tasks[1].completedAt, today);
  assert.equal(vault.read<HabitItem>('habits', [])[0].logs[today], 12);
  assert.equal(vault.read<PersonItem>('people', [])[0].logs.length, 1);
  assert.equal(vault.read<FlashcardItem>('flashcards', [])[0].reviewHistory?.length, 1);
  assert.equal(getWidgetTimer(vault).endsAt, at + 25 * 60_000);
});

test('launcher transaction keeps piastres and updates older wallets exactly once', () => {
  const vault = new MarkdownVault('test-widget-transaction', false);
  const wallet: WalletItem = { id: 'test-wallet', name: 'Cash', kind: 'cash', balance: 40, currency: 'EGP', color: '#fff', iconName: 'Banknote', includeInTotal: true };
  vault.update('wallets', [wallet], []);
  const expense = { type: 'expense' as const, amount: '١٢٫٣٤', category: 'Food', note: 'Widget' };
  send(vault, 'finances', wallet.id, expense);
  send(vault, 'finances', wallet.id, expense);
  const transactions = vault.read<TransactionItem>('transactions', []);
  assert.equal(transactions.length, 1);
  assert.equal(transactions[0].amount, 12.34);
  assert.equal(walletBalances(vault.read('wallets', []), transactions)[0].balance, 27.66);
});
