import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyWalletTransaction,
  calculateDailyGamificationReward,
  calculateHabitMetrics,
  calculateNextSrsReview,
  calculateProjectProgress,
  computeDraggedRange,
  computeExpensePriorityReport,
  computeFinanceSummary,
  computeMovedTaskTimes,
  computeResizedTaskEnd,
  formatArabicDuration,
  formatCurrency,
  getDefaultExpensePriority,
  isHabitCompletedOnDate,
  isHabitRelapsedOnDate,
  minutesToTime,
  parseTransactionAmount,
  shiftIsoDate,
  snapMinutesToInterval,
  timeToMinutes,
  validateTaskTitle,
  validateTransactionInput,
} from './lifeOsLogic';
import type { FlashcardItem, HabitItem, TaskItem, TransactionItem, WalletItem } from '../types/lifeos';

test('calculateProjectProgress computes accurate completion ratio ignoring deleted tasks', () => {
  const tasks: TaskItem[] = [
    { id: '1', title: 'A', description: '', status: 'done', priority: 'high', tags: [], subtasks: [], attachments: [], projectId: 'p1', createdAt: '2026-11-20' },
    { id: '2', title: 'B', description: '', status: 'todo', priority: 'medium', tags: [], subtasks: [], attachments: [], projectId: 'p1', createdAt: '2026-11-21' },
    { id: '3', title: 'C', description: '', status: 'done', priority: 'low', tags: [], subtasks: [], attachments: [], projectId: 'p1', createdAt: '2026-11-22', deletedAt: '2026-11-25' },
    { id: '4', title: 'D', description: '', status: 'done', priority: 'low', tags: [], subtasks: [], attachments: [], projectId: 'p2', createdAt: '2026-11-22' },
  ];

  assert.deepEqual(calculateProjectProgress('p1', tasks), {
    total: 2,
    completed: 1,
    percent: 50,
  });
  assert.deepEqual(calculateProjectProgress('unknown', tasks), {
    total: 0,
    completed: 0,
    percent: 0,
  });
});

test('calculateHabitMetrics tracks binary streaks and quantity targets accurately', () => {
  const today = '2026-11-28';
  const waterHabit: HabitItem = {
    id: 'h1',
    title: 'شرب المياه',
    iconName: 'Droplets',
    color: '#0EA5E9',
    type: 'quantity',
    target: 2500,
    unit: 'مل',
    schedule: 'يوميًا',
    logs: {
      '2026-11-28': 2500,
      '2026-11-27': 2700,
      '2026-11-26': 2500,
      '2026-11-25': 1200, // below target breaks streak
    },
  };

  const metrics = calculateHabitMetrics(waterHabit, today);
  assert.equal(metrics.streak, 3);
  assert.equal(metrics.completed14d, 3);
  assert.equal(metrics.adherence14d, Math.round((3 / 14) * 100));
});

test('avoidance habits auto-complete on new days until relapsed and ignore future days', () => {
  const today = '2026-11-28';
  const noSugar: HabitItem = {
    id: 'h-avoid',
    title: 'الامتناع عن السكر المضاف',
    iconName: 'CandyOff',
    color: '#E11D48',
    type: 'avoid',
    schedule: 'يوميًا (امتناع)',
    createdAt: '2026-11-20',
    logs: {
      '2026-11-25': 'relapsed',
    },
  };

  // Today auto-completes without clicking anything
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-28', today), true);
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-27', today), true);
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-26', today), true);
  // Relapsed day is NOT completed
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-25', today), false);
  assert.equal(isHabitRelapsedOnDate(noSugar, '2026-11-25'), true);
  // Future day is never auto-completed
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-29', today), false);
  // Day before createdAt is not auto-completed
  assert.equal(isHabitCompletedOnDate(noSugar, '2026-11-19', today), false);

  const metrics = calculateHabitMetrics(noSugar, today);
  assert.equal(metrics.streak, 3); // Nov 26, 27, 28
});

test('calculateNextSrsReview updates intervals and ease factor for again/hard/good/easy', () => {
  const card: FlashcardItem = {
    id: 'c1',
    deck: 'System Design',
    cardType: 'concept',
    front: 'Q',
    back: 'A',
    easeFactor: 2.5,
    intervalDays: 4,
    repetitions: 2,
    dueDate: '2026-11-28',
  };

  const again = calculateNextSrsReview(card, 'again', '2026-11-28');
  assert.equal(again.intervalDays, 1);
  assert.equal(again.repetitions, 0);
  assert.equal(again.dueDate, '2026-11-29');

  const good = calculateNextSrsReview(card, 'good', '2026-11-28');
  assert.equal(good.intervalDays, 10);
  assert.equal(good.dueDate, '2026-12-08');

  const easy = calculateNextSrsReview(card, 'easy', '2026-11-28');
  assert.equal(easy.intervalDays, 13);
  assert.ok(easy.easeFactor > card.easeFactor);
});

test('computeFinanceSummary and applyWalletTransaction isolate transfers from income/expense', () => {
  const wallets: WalletItem[] = [
    { id: 'w1', name: 'بنك', kind: 'bank', balance: 20000, currency: 'ج.م', color: '#0EA5E9', iconName: 'Landmark', includeInTotal: true },
    { id: 'w2', name: 'ادخار', kind: 'savings', balance: 15000, currency: 'ج.م', color: '#8B5CF6', iconName: 'PiggyBank', includeInTotal: false },
  ];

  const txs: TransactionItem[] = [
    { id: 't1', type: 'income', amount: 10000, currency: 'ج.م', category: 'الراتب', walletId: 'w1', date: '2026-11-25', time: '09:00', note: '' },
    { id: 't2', type: 'expense', amount: 2500, currency: 'ج.م', category: 'الغذاء', walletId: 'w1', date: '2026-11-26', time: '14:00', note: '' },
    { id: 't3', type: 'transfer', amount: 3000, currency: 'ج.م', category: 'تحويل رصيد', walletId: 'w1', toWalletId: 'w2', date: '2026-11-27', time: '16:00', note: '' },
  ];

  const summary = computeFinanceSummary(wallets, txs);
  assert.equal(summary.totalBalance, 20000); // w2 excluded from total
  assert.equal(summary.totalIncome, 10000);
  assert.equal(summary.totalExpense, 2500);
  assert.equal(summary.totalTransfers, 3000);
  assert.equal(summary.netCashflow, 7500);

  const afterTransfer = applyWalletTransaction(wallets, {
    type: 'transfer',
    amount: 3000,
    walletId: 'w1',
    toWalletId: 'w2',
  });
  assert.equal(afterTransfer[0].balance, 17000);
  assert.equal(afterTransfer[1].balance, 18000);
});

test('validation helpers reject empty tasks and invalid transfers', () => {
  assert.ok(validateTaskTitle('   ') !== null);
  assert.equal(validateTaskTitle('مراجعة خطة التصميم'), null);

  assert.ok(validateTransactionInput({ type: 'transfer', amount: 500, walletId: 'w1', toWalletId: 'w1' }) !== null);
  assert.ok(validateTransactionInput({ type: 'expense', amount: 0, walletId: 'w1' }) !== null);
  assert.equal(validateTransactionInput({ type: 'transfer', amount: 500, walletId: 'w1', toWalletId: 'w2' }), null);
});

test('wallet entries accept piastres typed with Arabic or Latin numerals', () => {
  for (const amount of ['120.50', '١٢٠٫٥٠', '۱۲۰٫۵۰', '120,50']) {
    assert.equal(parseTransactionAmount(amount), 120.5);
  }
  const amount = parseTransactionAmount('٠٫٧٥');
  assert.equal(validateTransactionInput({ type: 'expense', amount, walletId: 'w1' }), null);
  assert.equal(amount, 0.75);
  assert.ok(Number.isNaN(parseTransactionAmount('120.501')));
  assert.ok(Number.isNaN(parseTransactionAmount('1e2')));
  assert.equal(formatCurrency(120.5, false), '120.50 ج.م');
});

test('privacy formatting and 15-minute calendar drag/move/resize helpers behave deterministically', () => {
  assert.equal(formatCurrency(12500, true), '•••••');
  assert.equal(formatCurrency(12500, false), '12,500 ج.م');
  assert.equal(shiftIsoDate('2026-11-28', 3), '2026-12-01');
  assert.equal(timeToMinutes('10:30'), 630);
  assert.equal(minutesToTime(642), '10:45');

  // Quarter-hour drag-to-select (10:15 to 11:30)
  assert.equal(snapMinutesToInterval(614), 615);
  const range = computeDraggedRange(614, 688);
  assert.equal(range.startTime, '10:15');
  assert.equal(range.endTime, '11:30');
  assert.equal(range.durationMinutes, 75);

  // Move existing task by +15 minutes (10:00-11:30 -> 10:15-11:45)
  const moved = computeMovedTaskTimes(600, 690, 16);
  assert.equal(moved.startTime, '10:15');
  assert.equal(moved.endTime, '11:45');

  // Resize existing task by +30 minutes (10:15-11:00 -> 10:15-11:30)
  const resizedEnd = computeResizedTaskEnd(615, 660, 31);
  assert.equal(resizedEnd, '11:30');
});

test('expense priority defaults and 3-tier report (essential/normal/leisure) aggregate accurately', () => {
  // Built-in importance defaults: parent vs subcategory
  assert.equal(getDefaultExpensePriority('الغذاء'), 'essential');
  assert.equal(getDefaultExpensePriority('الغذاء', 'المقاهي'), 'leisure');
  assert.equal(getDefaultExpensePriority('فواتير', 'الكهرباء'), 'essential');
  assert.equal(getDefaultExpensePriority('فواتير', 'التلفاز'), 'leisure');
  assert.equal(getDefaultExpensePriority('التسوق', 'ملابس'), 'normal');
  assert.equal(getDefaultExpensePriority('التسوق', 'اكسسوارات'), 'leisure');
  // User override takes precedence
  assert.equal(
    getDefaultExpensePriority('الغذاء', 'المقاهي', { 'الغذاء/المقاهي': 'normal' }),
    'normal'
  );

  const report = computeExpensePriorityReport([
    {
      id: '1',
      type: 'expense',
      amount: 1000,
      currency: 'ج.م',
      category: 'فواتير',
      subCategory: 'الكهرباء',
      walletId: 'w1',
      date: '2026-11-28',
      time: '10:00',
      note: '',
      // no explicit priority -> resolves to essential
    },
    {
      id: '2',
      type: 'expense',
      amount: 600,
      currency: 'ج.م',
      category: 'التسوق',
      subCategory: 'ملابس',
      walletId: 'w1',
      date: '2026-11-28',
      time: '11:00',
      note: '',
      priority: 'normal',
    },
    {
      id: '3',
      type: 'expense',
      amount: 400,
      currency: 'ج.م',
      category: 'الغذاء',
      subCategory: 'المقاهي',
      walletId: 'w1',
      date: '2026-11-28',
      time: '12:00',
      note: '',
      // resolves to leisure
    },
    {
      id: '4',
      type: 'transfer',
      amount: 5000,
      currency: 'ج.م',
      category: 'تحويل رصيد',
      walletId: 'w1',
      toWalletId: 'w2',
      date: '2026-11-28',
      time: '13:00',
      note: '',
    },
  ]);

  assert.equal(report.totalExpense, 2000);
  assert.equal(report.totalCount, 3); // transfer ignored
  assert.equal(report.tiers[0].priority, 'essential');
  assert.equal(report.tiers[0].total, 1000);
  assert.equal(report.tiers[0].percentage, 50);
  assert.equal(report.tiers[1].priority, 'normal');
  assert.equal(report.tiers[1].total, 600);
  assert.equal(report.tiers[1].percentage, 30);
  assert.equal(report.tiers[2].priority, 'leisure');
  assert.equal(report.tiers[2].total, 400);
  assert.equal(report.tiers[2].percentage, 20);
});

test('daily gamification computes exact proportional reward for equal tasks and weighted reward by duration + flag', () => {
  // User exact example: 4 equal 1-hour tasks, 2-hour (120m) entertainment reward
  const mkTask = (
    id: string,
    status: 'todo' | 'done',
    durationMinutes: number,
    priority: 'urgent' | 'high' | 'medium' | 'low' | 'none' = 'medium'
  ) => ({
    id,
    title: id,
    description: '',
    status,
    priority,
    durationMinutes,
    tags: [],
    subtasks: [],
    attachments: [],
    dueDate: '2026-11-28',
    createdAt: '2026-11-28',
  });

  // 4/4 done -> 120m (ساعتان)
  const r4 = calculateDailyGamificationReward(
    [mkTask('1', 'done', 60), mkTask('2', 'done', 60), mkTask('3', 'done', 60), mkTask('4', 'done', 60)],
    120,
    '2026-11-28'
  );
  assert.equal(r4.earnedMinutes, 120);
  assert.equal(r4.weightedPercent, 100);
  assert.equal(formatArabicDuration(r4.earnedMinutes), 'ساعتان');

  // 3/4 done -> 90m (ساعة ونصف)
  const r3 = calculateDailyGamificationReward(
    [mkTask('1', 'done', 60), mkTask('2', 'done', 60), mkTask('3', 'done', 60), mkTask('4', 'todo', 60)],
    120,
    '2026-11-28'
  );
  assert.equal(r3.earnedMinutes, 90);
  assert.equal(r3.weightedPercent, 75);
  assert.equal(formatArabicDuration(r3.earnedMinutes), 'ساعة ونصف');

  // 2/4 done -> 60m (ساعة)
  const r2 = calculateDailyGamificationReward(
    [mkTask('1', 'done', 60), mkTask('2', 'done', 60), mkTask('3', 'todo', 60), mkTask('4', 'todo', 60)],
    120,
    '2026-11-28'
  );
  assert.equal(r2.earnedMinutes, 60);
  assert.equal(formatArabicDuration(r2.earnedMinutes), 'ساعة');

  // Weighted by duration AND importance flag:
  // Task A: 60m * urgent (2.0) = 120 score (done)
  // Task B: 60m * medium (1.0) = 60 score (todo)
  // Total = 180 -> completing Task A unlocks 120/180 = 67% = 80 minutes of 120m
  const weighted = calculateDailyGamificationReward(
    [mkTask('A', 'done', 60, 'urgent'), mkTask('B', 'todo', 60, 'medium')],
    120,
    '2026-11-28'
  );
  assert.equal(weighted.earnedMinutes, 80);
  assert.equal(weighted.weightedPercent, 67);
  assert.equal(weighted.breakdownByTaskId['A'].rewardMinutesWorth, 80);
  assert.equal(weighted.breakdownByTaskId['B'].rewardMinutesWorth, 40);
});
