import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderDateTimes, taskReminders, wholeNumber } from './taskReminders';

const timestamp = (value: string) => new Date(value).getTime();

test('task reminder presets and custom offsets share the task date but retain distinct times', () => {
  assert.deepEqual(reminderDateTimes({
    dueDate: '2026-12-18', startTime: '09:30',
    reminders: [
      { kind: 'days-before', days: 0 },
      { kind: 'days-before', days: 3, time: '18:00' },
      { kind: 'days-before', days: 7 },
      { kind: 'minutes-before', minutes: 90 },
      { kind: 'days-before', days: 0, time: '09:30' },
    ],
  }), [
    '2026-12-11T09:30', '2026-12-15T18:00', '2026-12-18T08:00', '2026-12-18T09:30',
  ].map(timestamp));
});

test('legacy reminders and Arabic duration input remain usable', () => {
  assert.equal(wholeNumber('٣٧', 1, 480), 37);
  assert.equal(wholeNumber('12.5', 1, 480), undefined);
  assert.equal(wholeNumber('٤٨١', 1, 480), undefined);
  assert.deepEqual(taskReminders({ reminder: 'قبل الموعد بـ ١٥ دقيقة' }), [{ kind: 'minutes-before', minutes: 15 }]);
  assert.deepEqual(reminderDateTimes({ startDate: '2026-12-18', reminder: '١٣:٤٥' }), [timestamp('2026-12-18T13:45')]);
  assert.deepEqual(taskReminders({ reminder: 'قبلها بأسبوع', reminders: [] }), []);
  assert.deepEqual(reminderDateTimes({ reminder: '١٣:٤٥' }), []);
});
