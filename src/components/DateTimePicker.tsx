import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Picker, type PickerProps } from './Picker';
import { TODAY_ISO } from '../utils/lifeOsLogic';
import { arabicDigits, wholeNumber } from '../utils/taskReminders';

const calendarMonth = new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' });
const calendarDate = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const compactDate = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
const weekDays = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
const egyptianNumber = new Intl.NumberFormat('ar-EG');
const two = (number: number) => String(number).padStart(2, '0');

function dateKey(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), two(date.getMonth() + 1), two(date.getDate())].join('-');
}

function parseDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith('0000')) return;
  const date = new Date(text + 'T12:00:00');
  if (Number.isFinite(date.getTime()) && dateKey(date) === text) return date;
}

export function DateField({ required, ...props }: PickerProps & { required?: boolean }) {
  return <Picker {...props} hint={!props.value && !props.defaultValue} display={value => {
    const date = parseDate(value);
    return date ? compactDate.format(date) : 'اختَر التاريخ';
  }}>
    {(current, select) => <CalendarChoice current={current} select={select} required={required} />}
  </Picker>;
}

function CalendarChoice({ current, select, required }: {
  current: string; select: (value: string) => void; required?: boolean;
}) {
  const today = TODAY_ISO;
  const [month, setMonth] = useState(() => {
    const value = parseDate(current) ? current : today;
    return new Date(value.slice(0, 7) + '-01T12:00:00');
  });
  const [typed, setTyped] = useState('');
  const [invalid, setInvalid] = useState(false);
  const offset = (month.getDay() + 1) % 7;
  const last = new Date(month);
  last.setMonth(last.getMonth() + 1, 0);

  function moveMonth(change: number) {
    const next = new Date(month);
    next.setMonth(month.getMonth() + change);
    if (next.getFullYear() >= 1 && next.getFullYear() <= 9999) setMonth(next);
  }

  function applyTyped() {
    const next = arabicDigits(typed).trim();
    if (parseDate(next)) select(next);
    else setInvalid(true);
  }

  return <div className="space-y-2 px-1">
    <div className="flex items-center justify-between gap-2">
      <button type="button" aria-label="الشهر السابق" className="hz-picker-action size-10" onClick={() => moveMonth(-1)}>
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
      <strong aria-live="polite">{calendarMonth.format(month)}</strong>
      <button type="button" aria-label="الشهر التالي" className="hz-picker-action size-10" onClick={() => moveMonth(1)}>
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {weekDays.map(day => <span key={day} className="py-1 text-slate-500 dark:text-slate-400" aria-hidden="true">{day}</span>)}
      {Array.from({ length: offset }, (_, index) => <span key={'pad-' + index} aria-hidden="true" />)}
      {Array.from({ length: last.getDate() }, (_, index) => {
        const date = new Date(month);
        date.setDate(index + 1);
        const key = dateKey(date);
        return <button key={key} type="button" className="hz-picker-day" aria-label={calendarDate.format(date)}
          aria-pressed={key === current} aria-current={key === today ? 'date' : undefined}
          data-picker-focus={key === (current || today) || undefined} onClick={() => select(key)}>
          {egyptianNumber.format(index + 1)}
        </button>;
      })}
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="hz-picker-action min-h-10 px-3 text-sm" onClick={() => select(today)}>اليوم</button>
      {!required && current && <button type="button" className="hz-picker-action min-h-10 px-3 text-sm" onClick={() => select('')}>مسح التاريخ</button>}
    </div>
    <label className="block space-y-1 border-t border-slate-400/20 pt-2 text-sm">
      <span>كتابة التاريخ</span>
      <span className="flex gap-2">
        <input className="hz-picker-input flex-1" dir="ltr" placeholder="YYYY-MM-DD" value={typed} aria-invalid={invalid || undefined}
          onChange={event => { setTyped(event.target.value); setInvalid(false); }}
          onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); applyTyped(); } }} />
        <button type="button" className="hz-picker-primary px-4" onClick={applyTyped}>اختيار</button>
      </span>
    </label>
    {invalid && <p role="alert" className="text-sm text-rose-500">اكتب تاريخ صالح بصيغة سنة-شهر-يوم.</p>}
  </div>;
}

const monthName = new Intl.DateTimeFormat('ar-EG', { month: 'long' });

export function MonthField(props: PickerProps) {
  return <Picker {...props} display={value => calendarMonth.format(parseDate(value) ?? new Date())}>
    {(current, select) => <MonthChoice current={current} select={select} />}
  </Picker>;
}

function MonthChoice({ current, select }: { current: string; select: (value: string) => void }) {
  const [year, setYear] = useState(() => (parseDate(current) ?? new Date()).getFullYear());
  return <div className="space-y-3">
    <div className="flex items-center justify-between">
      <button type="button" aria-label="السنة السابقة" className="hz-picker-action size-10" disabled={year <= 1} onClick={() => setYear(year - 1)}>
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
      <strong aria-live="polite">{egyptianNumber.format(year)}</strong>
      <button type="button" aria-label="السنة التالية" className="hz-picker-action size-10" disabled={year >= 9999} onClick={() => setYear(year + 1)}>
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {Array.from({ length: 12 }, (_, index) => {
        const month = two(index + 1);
        const value = String(year).padStart(4, '0') + '-' + month + '-01';
        const selected = current.slice(0, 7) === value.slice(0, 7);
        return <button type="button" key={month} className="hz-picker-day p-1" aria-pressed={selected}
          data-picker-focus={selected || undefined} onClick={() => select(value)}>
          {monthName.format(new Date('2024-' + month + '-01T12:00:00'))}
        </button>;
      })}
    </div>
  </div>;
}

export function TimeField({ required, step, ...props }: PickerProps & { required?: boolean; step?: number }) {
  return <Picker {...props} hint={!props.value && !props.defaultValue} display={value => value ? <bdi>{value}</bdi> : 'اختَر الوقت'}>
    {(current, select) => <TimeChoice current={current} select={select} required={required} step={step} />}
  </Picker>;
}

function TimeChoice({ current, select, required, step }: {
  current: string; select: (value: string) => void; required?: boolean; step?: number;
}) {
  const [hour, setHour] = useState(current.split(':')[0] || '09');
  const [minute, setMinute] = useState(current.split(':')[1] || '00');
  const [invalid, setInvalid] = useState(false);

  function apply() {
    const hours = wholeNumber(hour, 0, 23);
    const minutes = wholeNumber(minute, 0, 59);
    if (hours === undefined || minutes === undefined) setInvalid(true);
    else select(two(hours) + ':' + two(minutes));
  }

  return <div className="space-y-3 px-1" onKeyDown={event => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
      event.preventDefault();
      apply();
    }
  }}>
    <div className="grid grid-cols-2 gap-2">
      <label className="grid gap-1 text-sm">الساعة (٠–٢٣)
        <input className="hz-picker-input text-center" dir="ltr" inputMode="numeric" maxLength={2} value={hour}
          onChange={event => { setHour(event.target.value); setInvalid(false); }} />
      </label>
      <label className="grid gap-1 text-sm">الدقيقة (٠–٥٩)
        <input className="hz-picker-input text-center" dir="ltr" inputMode="numeric" maxLength={2} value={minute}
          onChange={event => { setMinute(event.target.value); setInvalid(false); }} />
      </label>
    </div>
    {step === 900 && <div className="grid grid-cols-4 gap-2" dir="ltr">
      {['00', '15', '30', '45'].map(value => <button key={value} type="button" className="hz-picker-day"
        aria-label={value + ' دقيقة'} aria-pressed={minute === value} onClick={() => { setMinute(value); setInvalid(false); }}>{value}</button>)}
    </div>}
    {invalid && <p role="alert" className="text-sm text-rose-500">اكتب ساعة ودقيقة صالحين بنظام ٢٤ ساعة.</p>}
    <div className="flex flex-wrap justify-end gap-2">
      {!required && current && <button type="button" className="hz-picker-action min-h-10 px-3 text-sm" onClick={() => select('')}>مسح الوقت</button>}
      <button type="button" className="hz-picker-primary min-h-10 px-4 text-sm" onClick={apply}>اختيار</button>
    </div>
  </div>;
}
