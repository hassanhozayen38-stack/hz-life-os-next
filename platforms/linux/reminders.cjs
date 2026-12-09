'use strict';

function graceWindowMs(item) {
  return item && (item.app === 'tasks' || item.app === 'finances') ? 15 * 60_000 : 60_000;
}

function createReminderScheduler({
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = id => clearTimeout(id),
  deliver,
}) {
  const alarms = new Map();
  const fired = new Map();
  let active = 'local';

  function pruneFired(currentNow) {
    for (const [key, at] of fired) {
      if (currentNow - at > 48 * 60 * 60 * 1000) fired.delete(key);
    }
  }

  function firedKey(scope, item) {
    return `${scope}|${item.id}@${item.at}`;
  }

  function arm(scope, item) {
    const currentNow = now();
    const key = firedKey(scope, item);
    if (fired.has(key)) return {};
    const remaining = item.at - currentNow;
    if (remaining < -graceWindowMs(item)) return {};
    const delay = Math.min(2_147_000_000, Math.max(0, remaining));
    const timer = setTimer(() => {
      const tickNow = now();
      if (item.at > tickNow + 1000) {
        alarms.set(item.id, { item, ...arm(scope, item) });
        return;
      }
      if (fired.has(key)) return;
      fired.set(key, tickNow);
      pruneFired(tickNow);
      const notification = deliver(item);
      alarms.set(item.id, { item, notification, fired: true });
    }, delay);
    return { timer };
  }

  function apply(scope, reminders) {
    const list = Array.isArray(reminders) ? reminders : [];
    const next = new Map(list.map(reminder => [reminder.id, reminder]));
    for (const [id, alarm] of alarms) {
      const fresh = next.get(id);
      if (scope !== active || !fresh || fresh.at !== alarm.item.at) {
        if (alarm.timer) clearTimer(alarm.timer);
        alarm.notification?.close?.();
        alarms.delete(id);
      }
    }
    active = scope;
    for (const reminder of list) {
      if (!alarms.has(reminder.id)) {
        alarms.set(reminder.id, { item: reminder, ...arm(scope, reminder) });
      }
    }
  }

  function resync() {
    const currentNow = now();
    pruneFired(currentNow);
    for (const [id, alarm] of alarms) {
      if (alarm.fired) continue;
      if (alarm.timer) clearTimer(alarm.timer);
      alarms.set(id, { item: alarm.item, ...arm(active, alarm.item) });
    }
  }

  function clearAll() {
    apply('local', []);
  }

  return { apply, resync, clearAll, size: () => alarms.size };
}

module.exports = { createReminderScheduler, graceWindowMs };
