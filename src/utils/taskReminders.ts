import type { TaskItem, TaskReminder } from '../types/lifeos';
import { shiftIsoDate } from './lifeOsLogic';

type Schedule = Pick<TaskItem, 'dueDate' | 'startDate' | 'startTime' | 'endTime' | 'reminders' | 'reminder'>;
export const reminderMaxDays = 365;

export function arabicDigits(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) - (digit <= '٩' ? 0x660 : 0x6f0)));
}

export function wholeNumber(value: string, min: number, max: number) {
  const digits = arabicDigits(value).trim();
  const number = Number(digits);
  return /^\d+$/.test(digits) && Number.isSafeInteger(number) && number >= min && number <= max ? number : undefined;
}

const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

function validReminder(value: TaskReminder) {
  if (!value || typeof value !== 'object') return false;
  if (value.kind === 'days-before') {
    return Number.isInteger(value.days) && value.days >= 0 && value.days <= reminderMaxDays
      && (value.time === undefined || validTime(value.time));
  }
  return value.kind === 'minutes-before' && Number.isInteger(value.minutes) && value.minutes > 0
    && value.minutes <= reminderMaxDays * 1440;
}

export function taskReminders(task: Schedule): TaskReminder[] {
  if (Array.isArray(task.reminders)) return task.reminders.filter(validReminder);
  const legacy = arabicDigits(task.reminder ?? '').trim();
  if (!legacy || /^(?:بدون|لا يوجد|none)$/i.test(legacy)) return [];
  if (validTime(legacy)) return [{ kind: 'days-before', days: 0, time: legacy }];
  const match = legacy.match(/\d+/)?.[0];
  const amount = match ? Number(match) : undefined;
  if (/أسبوع|اسبوع|أسابيع|اسابيع/.test(legacy)) return [{ kind: 'days-before', days: 7 * (amount ?? 1) }];
  if (/يوم|أيام|ايام/.test(legacy)) {
    const days = amount ?? (/نفس/.test(legacy) ? 0 : /يومين/.test(legacy) ? 2 : 1);
    return [{ kind: 'days-before', days }];
  }
  const minutes = /ساع/.test(legacy) ? 60 * (amount ?? (/ساعتين/.test(legacy) ? 2 : 1)) : amount;
  return minutes ? [{ kind: 'minutes-before', minutes }] : [{ kind: 'days-before', days: 0 }];
}

export function reminderDateTimes(task: Schedule) {
  const date = task.dueDate ?? task.startDate;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))) return [];
  const time = (task.startDate && task.startDate !== date ? task.endTime : task.startTime ?? task.endTime) ?? '09:00';
  const base = new Date(`${date}T${time}`).getTime();
  return [...new Set(taskReminders(task).filter(validReminder).map(reminder =>
    reminder.kind === 'days-before'
      ? new Date(`${shiftIsoDate(date, -reminder.days)}T${reminder.time ?? time}`).getTime()
      : base - reminder.minutes * 60_000
  ).filter(Number.isFinite))].sort((a, b) => a - b);
}
