import { debtBalance, debtPaymentError, debtTransactionType } from './debtPlans';
import { FINANCE_CATEGORIES } from '../data/financeCategories';
import { activeTransactions, saveTransactionRecord, transferRecords } from './financeRecords';
import type { FocusTimerState } from '../store/LifeOSContext';
import type { DebtItem, DebtProfile, FlashcardItem, FocusSessionRecord, HabitItem, PersonItem, TaskItem, TransactionItem, WalletItem, ExpensePriority } from '../types/lifeos';
import { applyWalletTransaction, calculateNextSrsReview, getDefaultExpensePriority, isHabitCompletedOnDate, nextOccurrence, parseTransactionAmount, shiftIsoDate, todayIso } from '../utils/lifeOsLogic';
import { isActiveRecord, type MarkdownVault } from './vault';

export const EMPTY_FOCUS: FocusTimerState = {
  mode: 'focus', secondsLeft: 1500, running: false, round: 1, focusMinutes: 25, shortBreakMinutes: 5,
  longBreakMinutes: 15, roundsBeforeLongBreak: 4, autoStartNext: false, pinnedFullscreen: false,
};

export interface WidgetAction {
  uid: string;
  kind: 'tasks' | 'habits' | 'relationships' | 'focus' | 'focus-start' | 'focus-pause' | 'focus-skip' | 'focus-reset' | 'focus-end' | 'knowledge' | 'finances';
  item: string;
  at: number;
  focus?: { mode: FocusTimerState['mode']; secondsLeft: number; endsAt: number; round: number; notification: boolean; previousDeadline: number };
  data?: { type: 'income' | 'expense' | 'transfer'; toWalletId?: string; feeAmount?: string; feeCategory?: string; amount: string; category: string; subCategory?: string; priority?: ExpensePriority; note: string; debtId?: string; debtSpread?: boolean };
}

export function taskSuccessor(task: TaskItem): TaskItem | undefined {
  const anchor = task.dueDate ?? task.startDate;
  if (!anchor || !task.recurrence || task.recurrence === 'none') return;
  const next = nextOccurrence(anchor, task.recurrence);
  return {
    ...task, id: 'repeat-' + (task.seriesId ?? task.id).slice(0, 90) + '-' + next, seriesId: task.seriesId ?? task.id,
    status: 'todo', completedAt: undefined, dueDate: task.dueDate ? next : undefined,
    startDate: task.startDate ? shiftIsoDate(task.startDate, Math.round((Date.parse(next) - Date.parse(anchor)) / 86_400_000)) : undefined,
    subtasks: task.subtasks.map(subtask => ({ ...subtask, done: false })), completedPomodoros: 0,
  };
}

export function walletBalances(wallets: WalletItem[], transactions: TransactionItem[]) {
  const opening = wallets.filter(wallet => wallet.openingBalance !== undefined)
    .map(wallet => ({ ...wallet, balance: Math.round(wallet.openingBalance! * 100) }));
  const updated = activeTransactions(transactions).reduce((balances, entry) =>
    applyWalletTransaction(balances, { ...entry, amount: Math.round(entry.amount * 100) }), opening);
  const balances = new Map(updated.map(wallet => [wallet.id, wallet.balance / 100]));
  return wallets.map(wallet => ({ ...wallet, balance: balances.get(wallet.id) ?? wallet.balance }));
}

export const nativeFinanceIcon = (name: string) => 'widget_finance_' + name.toLowerCase();

export function nextFocusPhase(timer: FocusTimerState) {
  const focus = timer.mode === 'focus';
  const long = focus && timer.round % timer.roundsBeforeLongBreak === 0;
  const mode = focus ? long ? 'long_break' as const : 'short_break' as const : 'focus' as const;
  return { ...timer, mode, round: timer.round + (focus ? 0 : 1), running: false,
    secondsLeft: 60 * (focus ? long ? timer.longBreakMinutes : timer.shortBreakMinutes : timer.focusMinutes),
    pinnedFullscreen: false, endsAt: undefined };
}

export type FinanceWidgetData = ReturnType<typeof financeWidgetData>;
export function financeWidgetData(wallets: WalletItem[], overrides: Record<string, ExpensePriority> = {},
  debts: DebtItem[] = [], transactions: TransactionItem[] = [], profiles: DebtProfile[] = []) {
  const categories = FINANCE_CATEGORIES.flatMap(parent => [parent, ...(parent.children ?? [])].map(category => ({
    id: category.id, name: parent.name, subCategory: category === parent ? undefined : category.name,
    group: parent.group, icon: nativeFinanceIcon(category.iconName), color: category.bgFrom, colorTo: category.bgTo,
    priority: getDefaultExpensePriority(parent.name, category === parent ? undefined : category.name, overrides),
  })));
  const totals = new Map<string, number>();
  for (const wallet of wallets) {
    if (wallet.includeInTotal) totals.set(wallet.currency, (totals.get(wallet.currency) ?? 0) + Math.round(wallet.balance * 100));
  }
  return {
    balances: [...totals].map(([currency, cents]) => ({ currency, amount: cents / 100 })),
    categories,
    debtPlans: debts.flatMap(debt => {
      const balance = debtBalance(debt, transactions);
      if (balance.remainingCents <= 0) return [];
      const next = balance.installments[0];
      return [{ id: debt.id, title: debt.title, person: profiles.find(profile => profile.id === debt.profileId)?.name ?? debt.person,
        type: debtTransactionType(debt.direction), currency: debt.currency ?? wallets.find(wallet => wallet.id === debt.walletId)?.currency,
        nextCents: next?.amountCents ?? balance.remainingCents, remainingCents: balance.remainingCents,
        canSpread: balance.installments.length > 1 }];
    }),
    wallets: wallets.map(({ id, name, currency, balance }) => ({ id, name, currency, balance })),
  };
}

export function getWidgetTimer(vault: MarkdownVault) {
  return vault.read<{ id: string; value: FocusTimerState }>('focusTimer', []).find(item => item.id === 'current')?.value ?? EMPTY_FOCUS;
}

export function applyWidgetAction(vault: MarkdownVault, action: WidgetAction) {
  const date = todayIso(new Date(action.at));
  const { item } = action;
  switch (action.kind) {
    case 'tasks': {
      vault.update<TaskItem>('tasks', previous => {
        const task = previous.find(entry => entry.id === item && !entry.deletedAt && entry.status !== 'done');
        if (!task) return previous;
        const updated = previous.map(entry => entry.id === item ? { ...entry, status: 'done' as const, completedAt: date } : entry);
        const successor = taskSuccessor(task);
        return successor && !previous.some(entry => entry.id === successor.id) ? [successor, ...updated] : updated;
      }, []);
      break;
    }
    case 'habits':
      vault.update<HabitItem>('habits', previous => previous.map(habit =>
        habit.id === item && !habit.deletedAt && !isHabitCompletedOnDate(habit, date, date)
          ? { ...habit, logs: { ...habit.logs, [date]: habit.type === 'quantity' ? habit.target ?? 1 : true } } : habit), []);
      break;
    case 'relationships':
      vault.update<PersonItem>('people', previous => previous.map(person => person.id === item && isActiveRecord(person) && person.lastContactDate < date
        ? { ...person, lastContactDate: date, nextFollowUpDate: person.nextFollowUpDate ? shiftIsoDate(date, person.followUpDays ?? 7) : '',
            logs: [{ id: 'cl-' + action.uid, date, note: 'متابعة من الويدجت', channel: 'تواصل مباشر' }, ...person.logs] }
        : person), []);
      break;
    case 'knowledge': {
      const reviewedAt = new Date(action.at).toISOString();
      vault.update<FlashcardItem>('flashcards', previous => previous.map(card =>
        card.id === item && isActiveRecord(card) && card.dueDate <= date && !card.reviewHistory?.some(entry => entry.date === reviewedAt)
          ? { ...calculateNextSrsReview(card, 'good', date), reviewHistory: [...(card.reviewHistory ?? []), { date: reviewedAt, rating: 'good' }] }
          : card), []);
      break;
    }
    case 'focus':
    case 'focus-start':
    case 'focus-pause':
    case 'focus-skip':
    case 'focus-reset':
    case 'focus-end': {
      const timer = getWidgetTimer(vault);
      const deadline = timer.endsAt;
      let next: FocusTimerState;
      if (action.focus) {
        if ((timer.controlToken ?? '') !== item) break;
        const { mode, secondsLeft, endsAt, round, notification, previousDeadline } = action.focus;
        if (action.kind === 'focus-end' && (previousDeadline !== deadline || previousDeadline > action.at)) break;
        next = { ...timer, mode, secondsLeft, running: endsAt > 0, endsAt: endsAt || undefined, round,
          pinnedFullscreen: false, notificationActive: notification, controlToken: action.uid };
      } else if (action.kind === 'focus' && !timer.running) {
        const secondsLeft = timer.secondsLeft > 0 ? timer.secondsLeft : timer.focusMinutes * 60;
        next = { ...timer, secondsLeft, running: true, endsAt: action.at + secondsLeft * 1000, notificationActive: true };
      } else if (deadline && String(deadline) === item && action.at < deadline && action.kind === 'focus-pause') {
        next = { ...timer, running: false, pinnedFullscreen: false, endsAt: undefined,
          secondsLeft: Math.max(1, Math.ceil((deadline - action.at) / 1000)), notificationActive: true };
      } else if (deadline && String(deadline) === item && action.at < deadline && action.kind === 'focus-skip') {
        next = { ...nextFocusPhase(timer), notificationActive: true };
      } else if (action.kind === 'focus-end' && timer.running && deadline && deadline <= Date.now() && String(deadline) === item) {
        next = { ...nextFocusPhase(timer), notificationActive: true };
        if (timer.autoStartNext) next = { ...next, running: true, endsAt: Date.now() + next.secondsLeft * 1000 };
      } else break;

      vault.batch(editor => {
        if (action.kind === 'focus-end' && deadline && timer.mode === 'focus') {
          const id = 'fs-' + deadline;
          if (!vault.read<FocusSessionRecord>('focusSessions', []).some(session => session.id === id)) {
            const finished = new Date(deadline);
            editor.update<FocusSessionRecord>('focusSessions', previous => [{
              id, mode: 'focus', durationMinutes: timer.focusMinutes, taskId: timer.selectedTaskId, projectId: timer.selectedProjectId,
              completedAt: finished.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), date: todayIso(finished),
            }, ...previous], []);
            editor.update<TaskItem>('tasks', previous => previous.map(task => task.id === timer.selectedTaskId
              ? { ...task, completedPomodoros: (task.completedPomodoros ?? 0) + 1 } : task), []);
          }
        }
        editor.update('focusTimer', [{ id: 'current', value: next }], []);
      });
      break;
    }
    case 'finances': {
      const { data } = action;
      const wallets = vault.active<WalletItem>('wallets');
      const wallet = wallets.find(entry => entry.id === item);
      if (!data || !wallet || !['income', 'expense', 'transfer'].includes(data.type)) return;
      if (data.type === 'transfer' && (data.toWalletId === item || !wallets.some(row => row.id === data.toWalletId))) return;
      const amount = parseTransactionAmount(data.amount);
      if (!Number.isFinite(amount) || amount <= 0) return;
      const id = 'tx-' + action.uid;
      if (vault.read<TransactionItem>('transactions', []).some(entry => entry.id === id)) return;
      const priority = ['essential', 'normal', 'leisure'].includes(data.priority ?? '') ? data.priority : undefined;
      const entry: TransactionItem = { id, type: data.type, walletId: item, currency: wallet.currency, amount,
        date, time: new Date(action.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
        createdAt: new Date(action.at).toISOString(), category: data.category.trim() || 'أخرى', subCategory: data.subCategory,
        note: data.note, priority: data.type === 'expense' ? priority : undefined, toWalletId: data.type === 'transfer' ? data.toWalletId : undefined };
      if (data.debtId && data.type !== 'transfer') {
        const debt = vault.active<DebtItem>('debts').find(item => item.id === data.debtId);
        const error = debtPaymentError({ ...entry, debtId: data.debtId }, debt, vault.read('transactions', []), undefined, true);
        if (error) {
          entry.note = [entry.note, 'الدفعة اتسجلت من الويدجت. راجع ربطها بخطة الدين من تعديل المعاملة.'].filter(Boolean).join(' · ');
        } else {
          entry.debtId = data.debtId;
          entry.debtSpread = data.debtSpread || undefined;
          entry.category = data.type === 'income' ? 'استلام ديون و أقساط' : 'دفع ديون و أقساط';
          entry.subCategory = undefined;
          entry.priority = data.type === 'expense' ? 'essential' : undefined;
          entry.counterparty = debt?.person;
          entry.recurrence = 'none';
        }
      }
      const feeAmount = parseTransactionAmount(data.feeAmount ?? '0');
      const fee = data.type === 'transfer' && feeAmount > 0 ? {
        amount: feeAmount, category: data.feeCategory === 'رسوم سحب' ? 'رسوم سحب' as const : 'رسوم تحويل' as const,
      } : undefined;
      saveTransactionRecord(vault, entry, transferRecords([], entry, fee).slice(1));
      break;
    }
  }
}
