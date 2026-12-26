import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDueNotifications, buildReminders } from './summaries';
import type { TaskItem } from '../types/lifeos';
import type { FocusTimerState } from '../store/LifeOSContext';

const emptyTimer: FocusTimerState = {
  mode: 'focus',
  running: false,
  secondsLeft: 1500,
  round: 1,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
  autoStartNext: false,
  pinnedFullscreen: false,
  controlToken: '',
};

test('buildDueNotifications does NOT emit future task reminders before their scheduled trigger time', () => {
  const sundayTask: TaskItem = {
    id: 'task-sunday',
    title: 'مهمة يوم الأحد',
    description: '',
    status: 'todo',
    priority: 'medium',
    dueDate: '2026-12-27',
    reminders: [{ kind: 'days-before', days: 1, time: '09:00' }],
    tags: [],
    subtasks: [],
    attachments: [],
    createdAt: '2026-12-24T13:00:00Z',
  };

  const baseInput = {
    tasks: [sundayTask],
    events: [],
    habits: [],
    people: [],
    debts: [],
    transactions: [],
    books: [],
    flashcards: [],
    timer: emptyTimer,
  };

  // Thursday afternoon (2 days before Saturday 09:00 reminder): must NOT appear yet!
  const thursdayNow = new Date('2026-12-24T15:30:00').getTime();
  assert.equal(buildDueNotifications(baseInput, thursdayNow).length, 0);

  // Saturday 08:59 (1 minute before reminder): still must NOT appear!
  const beforeReminder = new Date('2026-12-26T08:59:00').getTime();
  assert.equal(buildDueNotifications(baseInput, beforeReminder).length, 0);

  // Saturday 09:05 (after reminder time): MUST appear now with task title!
  const afterReminder = new Date('2026-12-26T09:05:00').getTime();
  const due = buildDueNotifications(baseInput, afterReminder);
  assert.equal(due.length, 1);
  assert.equal(due[0].item, 'task-sunday');
  assert.equal(due[0].title, 'تذكير بمهمة: مهمة يوم الأحد');
  assert.equal(due[0].detail, 'مهمة يوم الأحد');

  // Scheduled reminders (Android / Desktop / Web) also carry the task title
  const futureTask: TaskItem = {
    ...sundayTask,
    id: 'task-future-title',
    title: 'مراجعة الفواتير الشهرية',
    dueDate: '2099-12-27',
    reminders: [{ kind: 'days-before', days: 1, time: '09:00' }],
  };
  const scheduled = buildReminders({ ...baseInput, tasks: [futureTask] });
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].title, 'تذكير بمهمة: مراجعة الفواتير الشهرية');

  // Tuesday 10:00 (> 48h after reminder): expired cleanly
  const expired = new Date('2026-12-29T10:00:00').getTime();
  assert.equal(buildDueNotifications(baseInput, expired).length, 0);
});
