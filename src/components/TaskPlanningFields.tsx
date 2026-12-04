import { ThemedSelect } from './Picker';
import { TimeField } from './DateTimePicker';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Subtask, TaskReminder } from '../types/lifeos';
import { formatArabicDuration } from '../utils/lifeOsLogic';
import { reminderMaxDays, wholeNumber } from '../utils/taskReminders';

const field = 'min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-inset px-2.5 py-2 text-sm';
const presets = [15, 30, 45, 60, 90, 120, 180];
export const maxDurationMinutes = 480;
export const parseTaskDuration = (value: string) => wholeNumber(value, 1, maxDurationMinutes);

export function TaskDurationField({ value, change }: { value: string; change: (value: string) => void }) {
  const [custom, setCustom] = useState(() => !presets.includes(Number(value)));
  return <fieldset className="flex min-w-0 flex-wrap items-end gap-2">
    <legend className="mb-1 text-xs font-semibold">مدة المهمة المقدّرة</legend>
    <ThemedSelect className={field} aria-label="مدة المهمة المقدّرة" value={custom ? 'custom' : value} onValueChange={selectedValue => {
      const next = selectedValue;
      setCustom(next === 'custom');
      if (next !== 'custom') change(next);
    }}>
      {presets.map(duration => <option key={duration} value={duration}>{formatArabicDuration(duration)}</option>)}
      <option value="custom">مدة مخصصة</option>
    </ThemedSelect>
    {custom && <input aria-label="المدة المخصصة بالدقائق" placeholder="المدة بالدقائق" value={value}
      inputMode="numeric" dir="ltr" onChange={event => change(event.target.value)} className={field + ' w-32'} />}
  </fieldset>;
}

const choices = { same: 'في نفس اليوم', day: 'قبلها بيوم', three: 'قبلها بـ٣ أيام', week: 'قبلها بأسبوع', custom: 'مخصص' };
type Mode = keyof typeof choices;
type Unit = 'minutes' | 'hours' | 'days';
type ReminderRow = { key: string; mode: Mode; unit: Unit; amount: string; time?: string };
const daysFor: Record<Exclude<Mode, 'custom'>, number> = { same: 0, day: 1, three: 3, week: 7 };
const maxFor: Record<Unit, number> = { minutes: reminderMaxDays * 1440, hours: reminderMaxDays * 24, days: reminderMaxDays };

export function reminderDraft(items: TaskReminder[]): ReminderRow[] {
  return items.map((item, position) => {
    const match = item.kind === 'days-before'
      ? (Object.keys(daysFor) as (keyof typeof daysFor)[]).find(mode => daysFor[mode] === item.days) : undefined;
    return { key: 'old-' + position, mode: match ?? 'custom',
      unit: item.kind === 'days-before' ? 'days' : item.minutes % 60 === 0 ? 'hours' : 'minutes',
      amount: String(item.kind === 'days-before' ? item.days : item.minutes % 60 === 0 ? item.minutes / 60 : item.minutes),
      time: item.kind === 'days-before' ? item.time : undefined };
  });
}

export function finishReminders(rows: ReminderRow[]): TaskReminder[] | undefined {
  const result: TaskReminder[] = [];
  for (const row of rows) {
    if (row.mode !== 'custom') {
      result.push({ kind: 'days-before', days: daysFor[row.mode], ...(row.time ? { time: row.time } : {}) });
      continue;
    }
    const amount = wholeNumber(row.amount, 1, maxFor[row.unit]);
    if (amount === undefined) return;
    result.push(row.unit === 'days'
      ? { kind: 'days-before', days: amount, ...(row.time ? { time: row.time } : {}) }
      : { kind: 'minutes-before', minutes: amount * (row.unit === 'hours' ? 60 : 1) });
  }
  return [...new Map(result.map(item => [JSON.stringify(item), item])).values()];
}

export function TaskReminderFields({ rows, change }: { rows: ReminderRow[]; change: (rows: ReminderRow[]) => void }) {
  const patch = (key: string, fields: Partial<ReminderRow>) => change(rows.map(row => row.key === key ? { ...row, ...fields } : row));
  return <fieldset className="min-w-0 space-y-2">
    <legend className="mb-1 text-xs font-semibold">تذكيرات المهمة</legend>
    {rows.map((row, index) => <div key={row.key} className="space-y-2 rounded-xl bg-subtle p-2">
      <div className="flex items-center gap-2">
        <ThemedSelect className={field + ' flex-1'} aria-label={`موعد التذكير ${index + 1}`} value={row.mode} onValueChange={selectedValue => {
          patch(row.key, { mode: selectedValue as Mode, time: undefined });
        }}>
          {Object.entries(choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </ThemedSelect>
        <button type="button" aria-label={`إزالة التذكير ${index + 1}`} onClick={() => change(rows.filter(item => item.key !== row.key))}
          className="grid size-10 place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10"><Trash2 className="size-4" /></button>
      </div>
      {row.mode === 'custom' && <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs">قبل الموعد بـ</span>
        <input className={field + ' w-20'} dir="ltr" inputMode="numeric" aria-label={`عدد وحدات التذكير ${index + 1}`}
          value={row.amount} onChange={event => patch(row.key, { amount: event.target.value })} />
        <ThemedSelect className={field} aria-label={`وحدة التذكير ${index + 1}`} value={row.unit}
          onValueChange={selectedValue => patch(row.key, { unit: selectedValue as Unit, time: undefined })}>
          <option value="minutes">دقائق</option><option value="hours">ساعات</option><option value="days">أيام</option>
        </ThemedSelect>
      </div>}
      {(row.mode !== 'custom' || row.unit === 'days') && <label className="flex flex-wrap items-center gap-2 text-xs">
        الوقت (اختياري)
        <TimeField aria-label={`وقت التذكير ${index + 1}`} className={field} value={row.time ?? ''} onValueChange={selectedValue => patch(row.key, { time: selectedValue || undefined })} />
      </label>}
    </div>)}
    <button type="button" onClick={() => change([...rows, { key: crypto.randomUUID(), mode: 'same', unit: 'minutes', amount: '30' }])}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:bg-sky-500/10">
      <Plus className="size-4" />إضافة تذكير
    </button>
  </fieldset>;
}

export function TaskSubtaskFields({ subtasks, change }: { subtasks: Subtask[]; change: (rows: Subtask[]) => void }) {
  const [title, setTitle] = useState('');
  function add() {
    if (!title.trim()) return;
    change([...subtasks, { id: 'st-' + crypto.randomUUID(), title: title.trim(), done: false }]);
    setTitle('');
  }
  return <fieldset className="min-w-0 space-y-2">
    <legend className="mb-1 text-xs font-semibold">المهام الفرعية ({subtasks.length})</legend>
    {subtasks.map(item => <div key={item.id} className="flex items-center justify-between gap-2">
      <label className="flex min-w-0 items-center gap-2 text-xs"><input type="checkbox" checked={item.done}
        onChange={event => change(subtasks.map(row => row.id === item.id ? { ...row, done: event.target.checked } : row))} />
        <span className={item.done ? 'line-through' : ''}>{item.title}</span></label>
      <button type="button" aria-label={`إزالة المهمة الفرعية ${item.title}`}
        onClick={() => change(subtasks.filter(row => row.id !== item.id))} className="grid size-9 shrink-0 place-items-center text-rose-500"><Trash2 className="size-4" /></button>
    </div>)}
    <div className="flex items-center gap-2">
      <input className={field + ' w-full'} aria-label="عنوان المهمة الفرعية" placeholder="عنوان المهمة الفرعية" value={title}
        onChange={event => setTitle(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); add(); }
        }} />
      <button type="button" disabled={!title.trim()} onClick={add}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-2.5 text-xs font-semibold text-white disabled:opacity-50">
        <Plus className="size-4" />إضافة فرعية
      </button>
    </div>
  </fieldset>;
}
