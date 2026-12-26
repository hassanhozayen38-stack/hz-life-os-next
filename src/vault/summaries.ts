import { contactRelations } from '../utils/contacts';
import { birthdayOnOrAfter } from '../utils/birthdays';
import { debtBalance, isDebtDate } from './debtPlans';
import { reminderDateTimes } from '../utils/taskReminders';
import { APP_REGISTRY } from '../data/appRegistry';
import type { FocusTimerState } from '../store/LifeOSContext';
import type {
  BookItem, CalendarEventItem, DebtItem, FlashcardItem, HabitItem, JournalEntry,
  KnowledgeNote, ParaItem, PersonItem, TaskItem, TransactionItem,
} from '../types/lifeos';
import { todayIso, shiftIsoDate, isHabitCompletedOnDate } from '../utils/lifeOsLogic';
import type { GoogleAccount } from './google';
import type { Reminder, WidgetSummary } from './platform';

const dateTime = (date: string, time: string) => new Date(`${date}T${time}`).valueOf();

export function buildReminders(input: {
  tasks: TaskItem[]; events: CalendarEventItem[]; habits: HabitItem[]; people: PersonItem[];
  debts: DebtItem[]; transactions?: TransactionItem[]; books: BookItem[]; flashcards: FlashcardItem[]; timer: FocusTimerState;
}): Reminder[] {
  const now = Date.now();
  const today = todayIso();
  const reminders: Reminder[] = [];
  const add = (app: string, item: string, title: string, date: string, time = '09:00', suffix = '') => {
    const at = dateTime(date, time);
    if (at > now - (app === 'finances' ? 15 * 60_000 : 60_000)) {
      reminders.push({ id: `${app}:${item}:${date}${suffix}`, app, item, title, at });
      return true;
    }
    return false;
  };

  for (const task of input.tasks) {
    if (task.deletedAt || task.status === 'done') continue;
    const taskTitle = task.title?.trim();
    const label = taskTitle ? `تذكير بمهمة: ${taskTitle}` : 'تذكير بمهمة';
    for (const at of reminderDateTimes(task)) {
      if (at > now - 15 * 60_000) reminders.push({
        id: `task:${task.id}:${at}`, title: label, app: 'tasks', item: task.id, at,
      });
    }
  }
  for (const event of input.events) add('calendar', event.id, 'موعد في التقويم', event.date, event.startTime);
  for (const habit of input.habits) {
    if (habit.deletedAt || !habit.reminderTime) continue;
    for (let offset = 0; offset < 7; offset++) {
      const date = shiftIsoDate(today, offset);
      if (habit.logs[date] === undefined) add('habits', habit.id, 'موعد تسجيل عادة', date, habit.reminderTime);
    }
  }
  for (const person of input.people) {
    if (person.nextFollowUpDate) add('relationships', person.id, 'موعد متابعة', person.nextFollowUpDate);
    if (person.birthday) {
      const date = birthdayOnOrAfter(person.birthday, today);
      if (date) add('relationships', person.id, 'عيد ميلاد', date, '09:00', ':birthday');
    }
  }
  for (const debt of input.debts) {
    if (debt.deletedAt) continue;
    const installments = debtBalance(debt, input.transactions ?? []).installments;
    const time = debt.paymentPlan ? debt.reminderTime : debt.reminderTime ?? '09:00';
    if (!time) continue;
    for (const row of installments) {
      if (isDebtDate(row.dueDate) && add('finances', debt.id, 'موعد سداد دين أو قسط', row.dueDate, time, ':installment')) break;
    }
  }
  for (const book of input.books) {
    if (book.readingReminder && book.status === 'reading') {
      for (let offset = 0; offset < 7; offset++) {
        add('library', book.id, 'وقت القراءة', shiftIsoDate(today, offset), book.readingReminder);
      }
    }
  }
  const nextReview = input.flashcards.map(card => card.dueDate).filter(date => date >= today).sort()[0];
  if (nextReview) add('knowledge', 'review', 'بطاقات جاهزة للمراجعة', nextReview);
  if (input.timer.running && input.timer.endsAt && input.timer.endsAt > now - 60_000) {
    reminders.push({ id: 'focus:' + input.timer.endsAt, title: 'انتهت مدة المؤقت', app: 'focus', at: input.timer.endsAt });
  }
  return reminders.sort((a, b) => a.at - b.at);
}

export interface DueNotificationSource extends Reminder {
  detail?: string;
}

const DUE_WINDOW_MS = 48 * 60 * 60_000;

export function buildDueNotifications(input: {
  tasks: TaskItem[]; events: CalendarEventItem[]; habits: HabitItem[]; people: PersonItem[];
  debts: DebtItem[]; transactions?: TransactionItem[]; books: BookItem[]; flashcards: FlashcardItem[]; timer: FocusTimerState;
}, now = Date.now()): DueNotificationSource[] {
  const today = todayIso();
  const minAt = now - DUE_WINDOW_MS;
  const due: DueNotificationSource[] = [];
  const add = (app: string, item: string, title: string, date: string, time = '09:00', suffix = '', detail?: string) => {
    const at = dateTime(date, time);
    if (at <= now && at >= minAt) {
      due.push({ id: `${app}:${item}:${date}${suffix}`, app, item, title, at, detail });
      return true;
    }
    return false;
  };

  for (const task of input.tasks) {
    if (task.deletedAt || task.status === 'done') continue;
    const taskTitle = task.title?.trim();
    const label = taskTitle ? `تذكير بمهمة: ${taskTitle}` : 'تذكير بمهمة';
    for (const at of reminderDateTimes(task)) {
      if (at <= now && at >= minAt) {
        due.push({
          id: `task:${task.id}:${at}`, title: label, app: 'tasks', item: task.id, at, detail: taskTitle,
        });
      }
    }
  }
  for (const event of input.events) add('calendar', event.id, 'موعد في التقويم', event.date, event.startTime, '', event.title);
  for (const habit of input.habits) {
    if (habit.deletedAt || !habit.reminderTime) continue;
    for (let offset = -2; offset <= 0; offset++) {
      const date = shiftIsoDate(today, offset);
      if (habit.logs[date] === undefined) add('habits', habit.id, 'موعد تسجيل عادة', date, habit.reminderTime, '', habit.title);
    }
  }
  for (const person of input.people) {
    if (person.nextFollowUpDate) add('relationships', person.id, 'موعد متابعة', person.nextFollowUpDate, '09:00', '', person.name);
    if (person.birthday) {
      const date = birthdayOnOrAfter(person.birthday, shiftIsoDate(today, -2));
      if (date) add('relationships', person.id, 'عيد ميلاد', date, '09:00', ':birthday', person.name);
    }
  }
  for (const debt of input.debts) {
    if (debt.deletedAt) continue;
    const installments = debtBalance(debt, input.transactions ?? []).installments;
    const time = debt.paymentPlan ? debt.reminderTime : debt.reminderTime ?? '09:00';
    if (!time) continue;
    for (const row of installments) {
      if (isDebtDate(row.dueDate) && add('finances', debt.id, 'موعد سداد دين أو قسط', row.dueDate, time, ':installment', debt.title)) break;
    }
  }
  for (const book of input.books) {
    if (book.readingReminder && book.status === 'reading') {
      for (let offset = -2; offset <= 0; offset++) {
        add('library', book.id, 'وقت القراءة', shiftIsoDate(today, offset), book.readingReminder, '', book.title);
      }
    }
  }
  const nextReview = input.flashcards.map(card => card.dueDate).filter(date => date <= today && date >= shiftIsoDate(today, -2)).sort()[0];
  if (nextReview) add('knowledge', 'review', 'بطاقات جاهزة للمراجعة', nextReview);
  if (input.timer.running && input.timer.endsAt && input.timer.endsAt <= now && input.timer.endsAt >= minAt) {
    due.push({ id: 'focus:' + input.timer.endsAt, title: 'انتهت مدة المؤقت', app: 'focus', at: input.timer.endsAt });
  }
  return due.sort((a, b) => b.at - a.at);
}

export function journalWidgetPrompt(date: string) {
  return ['إيه حاجة صغيرة فرّقت معاك النهارده؟', 'إيه اللي عايز تفتكره من النهارده؟', 'إيه حاجة اتعلمتها النهارده؟'][Number(date.slice(-2)) % 3];
}

export function buildWidgetSummaries(input: {
  tasks: TaskItem[]; calendarEvents: CalendarEventItem[]; habits: HabitItem[]; paraItems: ParaItem[];
  books: BookItem[]; notes: KnowledgeNote[]; flashcards: FlashcardItem[]; people: PersonItem[];
  debts: DebtItem[]; journalEntries: JournalEntry[]; focusTimer: FocusTimerState; account?: GoogleAccount;
}): WidgetSummary[] {
  const date = todayIso();
  const timer = input.focusTimer;
  const tasks = input.tasks.filter(task => !task.deletedAt && (task.dueDate === date || task.startDate === date) && task.status !== 'done')
    .sort((a, b) => (a.startTime ?? '').localeCompare(b.startTime ?? ''));
  const habits = input.habits.filter(habit => !habit.deletedAt);
  const events = input.calendarEvents.filter(event => event.date === date)
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
  const people = input.people.filter(person => person.nextFollowUpDate === date && person.lastContactDate !== date);
  const cards = input.flashcards.filter(card => card.dueDate <= date).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const dates = Array.from({ length: 7 }, (_, index) => shiftIsoDate(date, index - 6));
  const reading = input.books.filter(book => book.lastReadAt && (book.driveFileId || book.chapters.length))
    .sort((a, b) => b.lastReadAt!.localeCompare(a.lastReadAt!)).slice(0, 8);
  const lastBook = reading[0];
  const todayJournal = input.journalEntries.find(entry => entry.date === date);
  const sections: Record<string, Partial<WidgetSummary>> = {
    home: { detail: `${tasks.length} مهام اليوم` },
    tasks: { detail: 'كل مهام اليوم مكتملة', rows: tasks.map(task => ({ id: task.id, title: task.title, detail: task.startTime ?? task.endTime, group: task.startTime || task.endTime ? "بموعد" : "أي وقت" })) },
    calendar: { detail: 'مفيش أحداث اليوم', rows: events.map(event => ({ id: event.id, title: event.title, color: event.color,
      detail: event.allDay ? 'طول اليوم' : [event.startTime, event.endTime].filter(Boolean).join(' – ') })) },
    habits: { detail: 'مفيش عادات نشطة', rows: habits.map(habit => ({ id: habit.id, title: habit.title, color: habit.color, done: isHabitCompletedOnDate(habit, date), week: dates.map(day => isHabitCompletedOnDate(habit, day, date)),
      detail: habit.type === 'quantity' ? `${typeof habit.logs[date] === 'number' ? habit.logs[date] : 0} / ${habit.target ?? 1} ${habit.unit ?? ''}` : undefined })) },
    para: { detail: `${input.paraItems.filter(item => item.kind === 'project' && !item.deletedAt).length} مشروعات` },
    focus: { detail: timer.running ? 'جلسة جارية' : 'ابدأ المؤقت', endsAt: timer.running ? timer.endsAt : undefined,
      focus: { token: timer.controlToken, mode: timer.mode, secondsLeft: timer.secondsLeft, endsAt: timer.running ? timer.endsAt : undefined,
        round: timer.round, focusMinutes: timer.focusMinutes, shortBreakMinutes: timer.shortBreakMinutes, longBreakMinutes: timer.longBreakMinutes,
        roundsBeforeLongBreak: timer.roundsBeforeLongBreak, autoStartNext: timer.autoStartNext, notification: timer.running || Boolean(timer.notificationActive) },
    },
    library: { detail: lastBook ? lastBook.title + ' · ص ' + lastBook.currentPage : 'افتح المكتبة', item: lastBook?.id,
      rows: reading.map(book => ({ id: book.id, title: book.title, page: book.currentPage, total: book.totalPages })) },
    knowledge: { detail: cards.length ? `${cards.length} بطاقات للمراجعة اليوم` : '✓ خلّصت مراجعات اليوم',
      rows: cards.map(card => ({ id: card.id, title: card.front, answer: card.back })) },
    finances: { detail: 'الرصيد مقفول' },
    relationships: { detail: 'مفيش متابعات اليوم', rows: people.map(person => ({ id: person.id, title: person.name, color: person.color, detail: contactRelations(person).join("، ") || undefined, group: person.phoneOrEmail?.includes('@') ? 'رسائل' : person.phoneOrEmail ? 'مكالمات' : 'متابعات' })) },
    journal: { detail: todayJournal?.isDraft ? 'كمّل مسودة اليوم' : todayJournal ? 'افتح تدوينة اليوم' : 'اكتب تدوينة اليوم',
      item: date, week: dates.map(day => input.journalEntries.some(entry => entry.date === day && !entry.isDraft)),
      prompt: journalWidgetPrompt(date) },
    settings: { detail: input.account ? 'حساب Google مرتبط' : 'مساحة محلية' },
  };
  return APP_REGISTRY.map(app => ({
    id: app.id, label: app.id === 'knowledge' ? 'المعرفة والمراجعة' : app.nameAr, accent: app.accent, detail: '', date, ...sections[app.id],
  }));
}
