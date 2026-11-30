import { APP_REGISTRY } from '../data/appRegistry';
import type { FocusTimerState } from '../store/LifeOSContext';
import type {
  BookItem, CalendarEventItem, DebtItem, FlashcardItem, HabitItem, JournalEntry,
  KnowledgeNote, ParaItem, PersonItem, TaskItem,
} from '../types/lifeos';
import { TODAY_ISO, shiftIsoDate } from '../utils/lifeOsLogic';
import type { GoogleAccount } from './google';
import type { Reminder, WidgetSummary } from './platform';

const dateTime = (date: string, time: string) => new Date(`${date}T${time}`).valueOf();

export function buildReminders(input: {
  tasks: TaskItem[]; events: CalendarEventItem[]; habits: HabitItem[]; people: PersonItem[];
  debts: DebtItem[]; books: BookItem[]; flashcards: FlashcardItem[]; timer: FocusTimerState;
}): Reminder[] {
  const now = Date.now();
  const reminders: Reminder[] = [];
  const add = (app: string, item: string, title: string, date: string, time = '09:00', suffix = '') => {
    const at = dateTime(date, time);
    if (at > now - 60_000) reminders.push({ id: `${app}:${item}:${date}${suffix}`, app, item, title, at });
  };

  for (const task of input.tasks) {
    if (!task.deletedAt && task.status !== 'done' && task.dueDate && task.reminder && task.reminder !== 'بدون') {
      const due = dateTime(task.startDate ?? task.dueDate, task.startTime ?? task.endTime ?? '09:00');
      const advance = task.reminder.includes('ساعة') ? 60 : task.reminder.includes('يوم') ? 1440 : Number(task.reminder.match(/\d+/)?.[0] ?? 0);
      const at = due - advance * 60_000;
      if (at > now - 60_000) reminders.push({ id: 'task:' + task.id, title: 'تذكير بمهمة', app: 'tasks', item: task.id, at });
    }
  }
  for (const event of input.events) add('calendar', event.id, 'موعد في التقويم', event.date, event.startTime);
  for (const habit of input.habits) {
    if (habit.deletedAt || !habit.reminderTime) continue;
    for (let offset = 0; offset < 7; offset++) {
      const date = shiftIsoDate(TODAY_ISO, offset);
      if (habit.logs[date] === undefined) add('habits', habit.id, 'موعد تسجيل عادة', date, habit.reminderTime);
    }
  }
  for (const person of input.people) {
    add('relationships', person.id, 'موعد متابعة', person.nextFollowUpDate);
    if (person.birthday) {
      const date = TODAY_ISO.slice(0, 4) + '-' + person.birthday;
      const year = String(Number(date.slice(0, 4)) + 1);
      add('relationships', person.id, 'عيد ميلاد', date >= TODAY_ISO ? date : year + date.slice(4), '09:00', ':birthday');
    }
  }
  for (const debt of input.debts) {
    if (debt.paidAmount < debt.totalAmount) add('finances', debt.id, 'موعد قسط', debt.nextDueDate);
  }
  for (const book of input.books) {
    if (book.readingReminder && book.status === 'reading') {
      for (let offset = 0; offset < 7; offset++) {
        add('library', book.id, 'وقت القراءة', shiftIsoDate(TODAY_ISO, offset), book.readingReminder);
      }
    }
  }
  const nextReview = input.flashcards.map(card => card.dueDate).filter(date => date >= TODAY_ISO).sort()[0];
  if (nextReview) add('knowledge', 'review', 'بطاقات جاهزة للمراجعة', nextReview);
  if (input.timer.running && input.timer.endsAt && input.timer.endsAt > now - 60_000) {
    reminders.push({ id: 'focus:' + input.timer.endsAt, title: 'انتهت مدة المؤقت', app: 'focus', at: input.timer.endsAt });
  }
  return reminders.sort((a, b) => a.at - b.at).slice(0, 160);
}

export function buildWidgetSummaries(input: {
  tasks: TaskItem[]; calendarEvents: CalendarEventItem[]; habits: HabitItem[]; paraItems: ParaItem[];
  books: BookItem[]; notes: KnowledgeNote[]; flashcards: FlashcardItem[]; people: PersonItem[];
  debts: DebtItem[]; journalEntries: JournalEntry[]; focusTimer: FocusTimerState; account?: GoogleAccount;
}): WidgetSummary[] {
  const todayTasks = input.tasks.filter(task => !task.deletedAt && task.dueDate === TODAY_ISO && task.status !== 'done').length;
  const dueReview = input.flashcards.filter(card => card.dueDate <= TODAY_ISO).length;
  const reading = input.books.filter(book => book.status === 'reading' || book.status === 'rereading').length;
  const details: Record<string, string> = {
    home: `${todayTasks} مهام اليوم`,
    tasks: `${todayTasks} مهام متبقية اليوم`,
    calendar: `${input.calendarEvents.filter(event => event.date === TODAY_ISO).length} مواعيد اليوم`,
    habits: `${input.habits.filter(habit => !habit.deletedAt).length} عادات نشطة`,
    para: `${input.paraItems.filter(item => item.kind === 'project' && !item.deletedAt).length} مشروعات`,
    focus: input.focusTimer.running ? 'جلسة جارية' : 'افتح المؤقت',
    library: `${reading} كتب قيد القراءة`,
    knowledge: `${input.notes.filter(note => !note.deletedAt).length} ملاحظات`,
    finances: 'الأرصدة مخفية',
    relationships: `${input.people.filter(person => person.nextFollowUpDate <= TODAY_ISO).length} متابعات مستحقة`,
    journal: input.journalEntries.some(entry => entry.date === TODAY_ISO) ? 'تدوينة اليوم محفوظة' : 'افتح تدوينة اليوم',
    settings: input.account ? 'حساب Google مرتبط' : 'مساحة محلية',
  };
  return [
    ...APP_REGISTRY.map(app => ({ id: app.id, label: app.nameAr, detail: details[app.id], accent: app.accent,
      endsAt: app.id === 'focus' && input.focusTimer.running ? input.focusTimer.endsAt : undefined })),
    { id: 'review', label: 'المراجعة', detail: `${dueReview} بطاقات مستحقة`, accent: '#A855F7' },
    { id: 'reader', label: 'القارئ', detail: reading ? 'استأنف القراءة' : 'افتح المكتبة', accent: '#8B5CF6' },
    { id: 'debts', label: 'الديون', detail: 'التفاصيل داخل التطبيق', accent: '#14B8A6' },
  ];
}
