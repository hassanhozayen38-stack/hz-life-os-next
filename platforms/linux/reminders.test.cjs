'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createReminderScheduler } = require('./reminders.cjs');

test('desktop scheduler fires reminders on time, honors 15-minute task/finance grace, and avoids duplicates', () => {
  let clock = 1_700_000_000_000;
  let nextId = 1;
  const timers = new Map();
  const delivered = [];

  const scheduler = createReminderScheduler({
    now: () => clock,
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, runAt: clock + ms });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    deliver(item) {
      delivered.push(item.id);
      return { close() {} };
    },
  });

  scheduler.apply('owner@example.test', [
    { id: 'task:recent', app: 'tasks', title: 'مهمة متأخرة 5 دقائق', at: clock - 5 * 60_000 },
    { id: 'habit:old', app: 'habits', title: 'عادة قديمة', at: clock - 5 * 60_000 },
    { id: 'debt:future', app: 'finances', title: 'قسط قادم', at: clock + 60_000 },
  ]);

  // Task within 15-min grace fires immediately (delay 0), habit > 60s old is skipped.
  const ready = [...timers.entries()].filter(([, t]) => t.runAt <= clock);
  assert.equal(ready.length, 1);
  for (const [id, t] of ready) {
    timers.delete(id);
    t.fn();
  }
  assert.deepEqual(delivered, ['task:recent']);

  // Re-applying identical reminders does not double-fire task:recent.
  scheduler.apply('owner@example.test', [
    { id: 'task:recent', app: 'tasks', title: 'مهمة متأخرة 5 دقائق', at: clock - 5 * 60_000 },
    { id: 'debt:future', app: 'finances', title: 'قسط قادم', at: clock + 60_000 },
  ]);
  for (const [id, t] of [...timers.entries()]) {
    if (t.runAt <= clock) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.deepEqual(delivered, ['task:recent']);

  // Simulate OS sleep/suspend for 3 minutes: timer didn't fire during sleep, resync fires immediately on wake.
  clock += 3 * 60_000;
  scheduler.resync();
  for (const [id, t] of [...timers.entries()]) {
    if (t.runAt <= clock) {
      timers.delete(id);
      t.fn();
    }
  }
  assert.deepEqual(delivered, ['task:recent', 'debt:future']);
});

test('desktop scheduler cancels removed or rescheduled reminders', () => {
  const clock = 1_700_000_000_000;
  let nextId = 1;
  const timers = new Map();
  let closed = 0;

  const scheduler = createReminderScheduler({
    now: () => clock,
    setTimer(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, runAt: clock + ms });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    deliver() {
      return { close() { closed += 1; } };
    },
  });

  scheduler.apply('owner', [{ id: 'r1', app: 'tasks', title: 'تذكير', at: clock + 10_000 }]);
  assert.equal(timers.size, 1);
  scheduler.apply('owner', []);
  assert.equal(timers.size, 0);
  assert.equal(scheduler.size(), 0);
  assert.equal(closed, 0);
});
