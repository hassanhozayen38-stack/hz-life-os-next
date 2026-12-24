import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Picker, type PickerProps } from './Picker';
import { TODAY_ISO } from '../utils/lifeOsLogic';
import { arabicDigits, wholeNumber } from '../utils/taskReminders';
import { platform } from '../vault/platform';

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

export type TimePeriod = 'AM' | 'PM';

export function to12Hour(hhmm: string): { hour12: number; minute: number; period: TimePeriod } | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null;
  const [hStr, mStr] = hhmm.trim().split(':');
  const h24 = Number(hStr);
  const minute = Number(mStr);
  if (!Number.isInteger(h24) || !Number.isInteger(minute) || h24 < 0 || h24 > 23 || minute < 0 || minute > 59) return null;
  const period: TimePeriod = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

export function to24Hour(hour12: number, minute: number, period: TimePeriod): string | null {
  if (!Number.isInteger(hour12) || hour12 < 1 || hour12 > 12) return null;
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return two(h24) + ':' + two(minute);
}

export function formatTime12h(hhmm: string): string {
  const parsed = to12Hour(hhmm);
  if (!parsed) return '';
  return `${two(parsed.hour12)}:${two(parsed.minute)} ${parsed.period}`;
}

function isMobileTimeUi(): boolean {
  if (platform === 'Android') return true;
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(pointer: coarse)').matches && window.innerWidth < 768;
}

export function TimeField({ required, step, ...props }: PickerProps & { required?: boolean; step?: number }) {
  const [mobile, setMobile] = useState(isMobileTimeUi);
  useEffect(() => {
    if (platform === 'Android') return;
    const onResize = () => setMobile(isMobileTimeUi());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!mobile) {
    return <DesktopManualTimeField required={required} {...props} />;
  }

  return <Picker {...props} hint={!props.value && !props.defaultValue} display={value => {
    const formatted = formatTime12h(value);
    return formatted ? <bdi dir="ltr">{formatted}</bdi> : 'اختَر الوقت';
  }}>
    {(current, select) => <MobileClockTimeChoice current={current} select={select} required={required} step={step} />}
  </Picker>;
}

function DesktopManualTimeField({ 'aria-label': label, className, id, name, value, defaultValue, onValueChange, disabled, required }: PickerProps & { required?: boolean }) {
  const [stored, setStored] = useState(String(defaultValue ?? ''));
  const current = value === undefined ? stored : String(value);
  const parsed = to12Hour(current);

  const [hourText, setHourText] = useState(() => parsed ? two(parsed.hour12) : '');
  const [minuteText, setMinuteText] = useState(() => parsed ? two(parsed.minute) : '');
  const [period, setPeriod] = useState<TimePeriod>(() => parsed ? parsed.period : 'AM');
  const minuteRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const p = to12Hour(current);
    if (p) {
      setHourText(two(p.hour12));
      setMinuteText(two(p.minute));
      setPeriod(p.period);
    } else if (!current) {
      setHourText('');
      setMinuteText('');
    }
  }, [current]);

  const emit = (next: string) => {
    if (value === undefined) setStored(next);
    onValueChange?.(next);
  };

  const commit = (hStr: string, mStr: string, per: TimePeriod) => {
    const cleanH = arabicDigits(hStr).trim();
    const cleanM = arabicDigits(mStr).trim();
    if (!cleanH && !cleanM) {
      if (!required) emit('');
      return;
    }
    const h = wholeNumber(cleanH, 1, 12);
    const m = cleanM === '' ? 0 : wholeNumber(cleanM, 0, 59);
    if (h !== undefined && m !== undefined) {
      const converted = to24Hour(h, m, per);
      if (converted) emit(converted);
    }
  };

  const togglePeriod = (nextPeriod?: TimePeriod) => {
    const next = nextPeriod ?? (period === 'AM' ? 'PM' : 'AM');
    setPeriod(next);
    if (hourText) commit(hourText, minuteText || '00', next);
  };

  return (
    <div
      id={id}
      role="group"
      aria-label={label}
      dir="ltr"
      className={`inline-flex items-center gap-1 rounded-xl border border-slate-500/30 bg-inset px-2 py-1 text-sm ${disabled ? 'opacity-50 pointer-events-none' : ''} ${className ?? ''}`}
    >
      {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
      <input
        type="text"
        inputMode="numeric"
        maxLength={2}
        disabled={disabled}
        aria-label={`${label} - ساعة`}
        placeholder="hh"
        value={hourText}
        onChange={event => {
          const digits = arabicDigits(event.target.value).replace(/\D/g, '').slice(0, 2);
          setHourText(digits);
          const h = wholeNumber(digits, 1, 12);
          if (h !== undefined && (digits.length === 2 || h > 1)) {
            commit(digits, minuteText || '00', period);
            if (digits.length === 2) minuteRef.current?.focus();
          } else if (!digits && !minuteText && !required) {
            emit('');
          }
        }}
        onBlur={() => {
          const h = wholeNumber(arabicDigits(hourText), 1, 12);
          if (h !== undefined) {
            const m = wholeNumber(arabicDigits(minuteText || '0'), 0, 59) ?? 0;
            setHourText(two(h));
            setMinuteText(two(m));
            commit(two(h), two(m), period);
          }
        }}
        onKeyDown={event => {
          if (event.key === ':' || event.key === 'ArrowRight') {
            event.preventDefault();
            minuteRef.current?.focus();
          } else if (event.key.toLowerCase() === 'a') {
            event.preventDefault();
            togglePeriod('AM');
          } else if (event.key.toLowerCase() === 'p') {
            event.preventDefault();
            togglePeriod('PM');
          }
        }}
        className="w-7 bg-transparent text-center font-mono-num outline-none"
      />
      <span className="opacity-60 font-bold" aria-hidden="true">:</span>
      <input
        ref={minuteRef}
        type="text"
        inputMode="numeric"
        maxLength={2}
        disabled={disabled}
        aria-label={`${label} - دقيقة`}
        placeholder="mm"
        value={minuteText}
        onChange={event => {
          const digits = arabicDigits(event.target.value).replace(/\D/g, '').slice(0, 2);
          setMinuteText(digits);
          const m = wholeNumber(digits, 0, 59);
          if (m !== undefined && hourText) {
            commit(hourText, digits, period);
          }
        }}
        onBlur={() => {
          const m = wholeNumber(arabicDigits(minuteText), 0, 59);
          if (m !== undefined) {
            setMinuteText(two(m));
            if (hourText) commit(hourText, two(m), period);
          }
        }}
        onKeyDown={event => {
          if (event.key.toLowerCase() === 'a') {
            event.preventDefault();
            togglePeriod('AM');
          } else if (event.key.toLowerCase() === 'p') {
            event.preventDefault();
            togglePeriod('PM');
          }
        }}
        className="w-7 bg-transparent text-center font-mono-num outline-none"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => togglePeriod()}
        aria-label="تبديل AM / PM"
        className="ml-1 rounded-md bg-sky-600/15 hover:bg-sky-600/25 text-sky-600 dark:text-sky-300 px-1.5 py-0.5 text-xs font-bold font-mono-num transition-colors"
      >
        {period}
      </button>
      {!required && current && (
        <button
          type="button"
          disabled={disabled}
          aria-label="مسح الوقت"
          onClick={() => {
            setHourText('');
            setMinuteText('');
            emit('');
          }}
          className="ml-0.5 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

function MobileClockTimeChoice({ current, select, required }: {
  current: string; select: (value: string) => void; required?: boolean; step?: number;
}) {
  const initial = to12Hour(current) ?? { hour12: 9, minute: 0, period: 'AM' as TimePeriod };
  const [hour12, setHour12] = useState(initial.hour12);
  const [minute, setMinute] = useState(initial.minute);
  const [period, setPeriod] = useState<TimePeriod>(initial.period);
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');
  const dialRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const angleFromPointer = (clientX: number, clientY: number) => {
    const el = dialRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    return deg;
  };

  const applyFromPoint = (clientX: number, clientY: number) => {
    const deg = angleFromPointer(clientX, clientY);
    if (deg === null) return;
    if (mode === 'hour') {
      const h = Math.round(deg / 30) % 12;
      setHour12(h === 0 ? 12 : h);
    } else {
      const m = Math.round(deg / 6) % 60;
      setMinute(m);
    }
  };

  const onDialDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    applyFromPoint(event.clientX, event.clientY);
  };

  const onDialMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    applyFromPoint(event.clientX, event.clientY);
  };

  const onDialUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    dragging.current = false;
    applyFromPoint(event.clientX, event.clientY);
    if (mode === 'hour') {
      setMode('minute');
    }
  };

  const handAngle = mode === 'hour' ? (hour12 % 12) * 30 : minute * 6;
  const dialItems = mode === 'hour'
    ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const confirm = () => {
    const converted = to24Hour(hour12, minute, period);
    if (converted) select(converted);
  };

  return (
    <div className="space-y-4 px-1 select-none" dir="ltr">
      {/* Digital Display + AM/PM Toggle */}
      <div className="flex items-center justify-center gap-3">
        <div className="flex items-center gap-1 rounded-2xl bg-inset border border-slate-500/20 px-3 py-2 font-mono-num text-3xl font-bold">
          <button
            type="button"
            onClick={() => setMode('hour')}
            className={`rounded-xl px-2.5 py-1 transition-colors ${mode === 'hour' ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-300'}`}
          >
            {two(hour12)}
          </button>
          <span className="opacity-50">:</span>
          <button
            type="button"
            onClick={() => setMode('minute')}
            className={`rounded-xl px-2.5 py-1 transition-colors ${mode === 'minute' ? 'bg-sky-600 text-white' : 'text-slate-500 dark:text-slate-300'}`}
          >
            {two(minute)}
          </button>
        </div>

        <div className="flex flex-col gap-1">
          {(['AM', 'PM'] as const).map(p => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition-colors ${
                period === p
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'border-slate-500/25 bg-inset text-slate-600 dark:text-slate-300'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Step hint */}
      <p className="text-center text-xs text-slate-500 dark:text-slate-400" dir="rtl">
        {mode === 'hour' ? '١. اختر الساعة' : '٢. اختر الدقيقة'}
      </p>

      {/* Interactive Radial Analog Clock Dial */}
      <div
        ref={dialRef}
        onPointerDown={onDialDown}
        onPointerMove={onDialMove}
        onPointerUp={onDialUp}
        onPointerCancel={() => { dragging.current = false; }}
        className="relative mx-auto size-[232px] rounded-full bg-inset border border-slate-500/25 touch-none cursor-pointer"
      >
        {/* Center Pivot */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-sky-500 z-20" />

        {/* Rotating Clock Hand */}
        <div
          className="absolute left-1/2 bottom-1/2 w-0.5 origin-bottom bg-sky-500 z-10 pointer-events-none"
          style={{ height: '82px', transform: `translateX(-50%) rotate(${handAngle}deg)` }}
        >
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 size-8 rounded-full bg-sky-500/25 border-2 border-sky-500" />
        </div>

        {/* 12 Radial Numbers */}
        {dialItems.map((val, idx) => {
          const theta = ((idx * 30 - 90) * Math.PI) / 180;
          const radius = 90;
          const x = 116 + Math.cos(theta) * radius;
          const y = 116 + Math.sin(theta) * radius;
          const active = mode === 'hour' ? hour12 === val : minute === val;
          return (
            <span
              key={val}
              style={{ left: `${x}px`, top: `${y}px` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 size-8 rounded-full flex items-center justify-center text-xs font-mono-num font-bold pointer-events-none z-20 transition-colors ${
                active ? 'bg-sky-600 text-white' : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {mode === 'hour' ? val : two(val)}
            </span>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap justify-end gap-2 pt-1" dir="rtl">
        {!required && current && (
          <button type="button" className="hz-picker-action min-h-10 px-3 text-sm" onClick={() => select('')}>
            مسح الوقت
          </button>
        )}
        <button type="button" className="hz-picker-primary min-h-10 px-5 text-sm" onClick={confirm}>
          تأكيد ({formatTime12h(to24Hour(hour12, minute, period) ?? '09:00')})
        </button>
      </div>
    </div>
  );
}
