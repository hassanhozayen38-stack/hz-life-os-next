import { debtBalance, isDebtDate } from '../vault/debtPlans';
import { ThemedSelect } from '../components/Picker';
import { TimeField } from '../components/DateTimePicker';
import { RecordEditButton } from '../components/RecordEditButton';
import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripHorizontal,
  Lock,
  Plus,
  X,
} from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import {
  computeDraggedRange,
  computeMovedTaskTimes,
  computeResizedTaskEnd,
  minutesToTime,
  shiftIsoDate,
  snapMinutesToInterval,
  timeToMinutes,
  TODAY_ISO,
  validateTaskTitle,
} from '../utils/lifeOsLogic';

type CalView = 'month' | 'week' | 'day';
type SourceFilter = 'tasks' | 'google_calendar' | 'event' | 'followup' | 'birthday' | 'bill' | 'srs';

const DAY_START_HOUR = 8;
const DAY_END_HOUR = 23; // 08:00 to 23:00 (15 hours)
const DAY_START_MIN = DAY_START_HOUR * 60;
const DAY_END_MIN = DAY_END_HOUR * 60;
const HOUR_HEIGHT = 64; // 64px per hour => 16px per 15 minutes (quarter hour)
const TOTAL_TIMELINE_HEIGHT = (DAY_END_HOUR - DAY_START_HOUR) * HOUR_HEIGHT;
const HOURS = Array.from({ length: DAY_END_HOUR - DAY_START_HOUR }, (_, i) => i + DAY_START_HOUR);
const WEEKDAY_AR = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

type ActiveDragState =
  | {
      kind: 'create';
      anchorMinutes: number;
      currentMinutes: number;
    }
  | {
      kind: 'move';
      taskId: string;
      startClientY: number;
      origStartMin: number;
      origEndMin: number;
      previewStart: string;
      previewEnd: string;
    }
  | {
      kind: 'resize';
      taskId: string;
      startClientY: number;
      origStartMin: number;
      origEndMin: number;
      previewStart: string;
      previewEnd: string;
    };

export function CalendarApp() {
  const {
    tasks,
    addTask,
    updateTask,
    calendarEvents,
    addCalendarEvent,
    vault,
    debts,
    transactions,
    focusedItemId,
    clearFocusedItem,
    people,
    flashcards,
    markJourney,
    setNotificationsOpen,
    navigateToApp,
  } = useLifeOS();

  const [view, setView] = useState<CalView>('day');
  const [selectedDate, setSelectedDate] = useState<string>(TODAY_ISO);
  const [enabledSources, setEnabledSources] = useState<SourceFilter[]>([
    'tasks',
    'google_calendar',
    'event',
    'followup',
    'birthday',
    'bill',
    'srs',
  ]);

  // Quick Task Modal triggered by double-click on day, mobile '+', or 15-min drag selection
  const [quickModal, setQuickModal] = useState<{
    date: string;
    startTime?: string;
    endTime?: string;
  } | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickKind, setQuickKind] = useState<'task' | 'event'>('task');
  const [quickErr, setQuickErr] = useState<string | null>(null);

  // Continuous 15-minute drag state for Day View (create / move / resize)
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [hoverTimeLabel, setHoverTimeLabel] = useState<string | null>(null);

  React.useEffect(() => {
    const target = calendarEvents.find(event => event.id === focusedItemId);
    if (target) { setSelectedDate(target.date); setView('day'); clearFocusedItem(); }
  }, [calendarEvents, clearFocusedItem, focusedItemId]);

  const toggleSource = (src: SourceFilter) => {
    setEnabledSources((prev) => (prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src]));
  };

  // Unified items aggregated from Tasks, Google Calendar, Follow-ups, Birthdays, Bills, and SRS
  const allItems = useMemo(() => {
    const list: {
      id: string;
      title: string;
      date: string;
      allDay: boolean;
      startTime?: string;
      endTime?: string;
      source: SourceFilter;
      sourceLabel: string;
      readOnly?: boolean;
      color: string;
      taskId?: string;
    }[] = [];

    if (enabledSources.includes('tasks')) {
      for (const t of tasks.filter((x) => !x.deletedAt && x.dueDate)) {
        list.push({
          id: `cal-task-${t.id}`,
          title: t.title,
          date: t.dueDate!,
          allDay: !t.startTime,
          startTime: t.startTime,
          endTime: t.endTime ?? (t.startTime ? minutesToTime(timeToMinutes(t.startTime) + 60) : undefined),
          source: 'tasks',
          sourceLabel: 'مهمة HZ',
          color: '#0EA5E9',
          taskId: t.id,
        });
      }
    }

    for (const ev of calendarEvents) {
      if (ev.source === 'google_calendar' && !enabledSources.includes('google_calendar')) continue;
      if (ev.source === 'event' && !enabledSources.includes('event')) continue;
      if (ev.source === 'bill' && !enabledSources.includes('bill')) continue;
      list.push({
        id: ev.id,
        title: ev.title,
        date: ev.date,
        allDay: ev.allDay,
        startTime: ev.startTime,
        endTime: ev.endTime,
        source: ev.source === 'google_calendar' ? 'google_calendar' : ev.source === 'bill' ? 'bill' : 'event',
        sourceLabel: ev.calendarName ?? (ev.source === 'bill' ? 'فاتورة' : 'موعد'),
        readOnly: ev.readOnly,
        color: ev.color,
      });
    }

    if (enabledSources.includes('bill')) {
      for (const debt of debts) {
        for (const row of debtBalance(debt, transactions).installments) {
          if (isDebtDate(row.dueDate)) list.push({ id: 'debt-' + debt.id + '-' + row.dueDate, title: 'قسط مستحق', date: row.dueDate,
            allDay: true, source: 'bill', sourceLabel: 'الديون', color: '#14B8A6' });
        }
      }
    }

    if (enabledSources.includes('followup')) {
      for (const p of people) {
        if (!p.nextFollowUpDate) continue;
        list.push({
          id: `fu-${p.id}`,
          title: `متابعة: ${p.name}`,
          date: p.nextFollowUpDate,
          allDay: true,
          source: 'followup',
          sourceLabel: 'العلاقات',
          color: '#EC4899',
        });
      }
    }

    if (enabledSources.includes('birthday')) {
      for (const p of people) {
        if (p.birthday) {
          list.push({
            id: `bd-${p.id}`,
            title: `عيد ميلاد: ${p.name}`,
            date: selectedDate.slice(0, 4) + '-' + p.birthday,
            allDay: true,
            source: 'birthday',
            sourceLabel: 'مناسبة',
            color: '#F59E0B',
          });
        }
      }
    }

    if (enabledSources.includes('srs')) {
      const dueCountToday = flashcards.filter((f) => f.dueDate <= TODAY_ISO).length;
      if (dueCountToday > 0) {
        list.push({
          id: 'srs-due-today',
          title: `مراجعة ${dueCountToday} بطاقات مستحقة`,
          date: TODAY_ISO,
          allDay: true,
          source: 'srs',
          sourceLabel: 'المراجعة المتباعدة',
          color: '#8B5CF6',
        });
      }
    }

    return list;
  }, [tasks, calendarEvents, people, flashcards, enabledSources, debts, transactions, selectedDate]);

  const monthDays = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => shiftIsoDate('2026-11-14', i));
  }, []);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => shiftIsoDate(selectedDate, i - 1));
  }, [selectedDate]);

  const dayItems = useMemo(() => allItems.filter((it) => it.date === selectedDate), [allItems, selectedDate]);
  const dayAllDay = dayItems.filter((it) => it.allDay);
  const dayTimed = dayItems.filter((it) => !it.allDay && it.startTime);

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickModal) return;
    const err = validateTaskTitle(quickTitle);
    if (err) {
      setQuickErr(err);
      return;
    }
    if (quickModal.startTime && quickModal.endTime && quickModal.endTime <= quickModal.startTime) {
      setQuickErr('وقت الانتهاء بعد وقت البداية'); return;
    }
    if (quickKind === 'event') {
      addCalendarEvent({ title: quickTitle.trim(), date: quickModal.date, allDay: !quickModal.startTime,
        startTime: quickModal.startTime, endTime: quickModal.endTime, source: 'event', color: '#0EA5E9' });
      setQuickModal(null); setQuickTitle(''); setQuickKind('task'); return;
    }
    addTask({
      title: quickTitle,
      dueDate: quickModal.date,
      startDate: quickModal.date,
      startTime: quickModal.startTime,
      endTime: quickModal.endTime,
    });
    markJourney('calendarSchedule');
    setQuickTitle('');
    setQuickModal(null);
  };

  const adjustTaskTime = (taskId: string, newStart: string, newEnd: string) => {
    updateTask(taskId, { startTime: newStart, endTime: newEnd });
    markJourney('calendarSchedule');
  };

  const shiftSelectedTask = (
    taskId: string,
    currentStart: string,
    currentEnd: string,
    deltaMinutes: number,
    mode: 'move' | 'resize'
  ) => {
    const s = timeToMinutes(currentStart);
    const e = timeToMinutes(currentEnd);
    if (mode === 'move') {
      const moved = computeMovedTaskTimes(s, e, deltaMinutes, 15, DAY_START_MIN, DAY_END_MIN);
      adjustTaskTime(taskId, moved.startTime, moved.endTime);
    } else {
      const nextEnd = computeResizedTaskEnd(s, e, deltaMinutes, 15, DAY_END_MIN);
      adjustTaskTime(taskId, currentStart, nextEnd);
    }
  };

  // Convert pointer Y coordinate inside timeline into snapped 15-minute timestamp
  const clientYToMinutes = (clientY: number): number => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return DAY_START_MIN;
    const offsetY = Math.max(0, Math.min(TOTAL_TIMELINE_HEIGHT, clientY - rect.top));
    const rawMinutes = DAY_START_MIN + (offsetY / HOUR_HEIGHT) * 60;
    return snapMinutesToInterval(rawMinutes, 15, DAY_START_MIN, DAY_END_MIN);
  };

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const mins = clientYToMinutes(e.clientY);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      kind: 'create',
      anchorMinutes: mins,
      currentMinutes: mins + 15,
    });
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) {
      const snapped = clientYToMinutes(e.clientY);
      setHoverTimeLabel(minutesToTime(snapped));
      return;
    }

    if (dragState.kind === 'create') {
      const mins = clientYToMinutes(e.clientY);
      setDragState({ ...dragState, currentMinutes: mins });
      return;
    }

    const deltaPx = e.clientY - dragState.startClientY;
    const deltaMinutes = (deltaPx / HOUR_HEIGHT) * 60;

    if (dragState.kind === 'move') {
      const moved = computeMovedTaskTimes(
        dragState.origStartMin,
        dragState.origEndMin,
        deltaMinutes,
        15,
        DAY_START_MIN,
        DAY_END_MIN
      );
      setDragState({
        ...dragState,
        previewStart: moved.startTime,
        previewEnd: moved.endTime,
      });
    } else if (dragState.kind === 'resize') {
      const nextEnd = computeResizedTaskEnd(
        dragState.origStartMin,
        dragState.origEndMin,
        deltaMinutes,
        15,
        DAY_END_MIN
      );
      setDragState({
        ...dragState,
        previewEnd: nextEnd,
      });
    }
  };

  const handleTimelinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (dragState.kind === 'create') {
      const range = computeDraggedRange(
        dragState.anchorMinutes,
        dragState.currentMinutes,
        15,
        DAY_START_MIN,
        DAY_END_MIN
      );
      setQuickModal({
        date: selectedDate,
        startTime: range.startTime,
        endTime: range.endTime,
      });
    } else if (dragState.kind === 'move' || dragState.kind === 'resize') {
      adjustTaskTime(dragState.taskId, dragState.previewStart, dragState.previewEnd);
    }
    setDragState(null);
  };

  const startTaskDrag = (
    e: React.PointerEvent,
    taskId: string,
    startTime: string,
    endTime: string,
    kind: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    timelineRef.current?.setPointerCapture(e.pointerId);
    setDragState({
      kind,
      taskId,
      startClientY: e.clientY,
      origStartMin: timeToMinutes(startTime),
      origEndMin: timeToMinutes(endTime),
      previewStart: startTime,
      previewEnd: endTime,
    });
  };

  const createSelectionPreview =
    dragState?.kind === 'create'
      ? computeDraggedRange(dragState.anchorMinutes, dragState.currentMinutes, 15, DAY_START_MIN, DAY_END_MIN)
      : null;

  return (
    <div className="space-y-5">
      {/* Top Bar: View Switcher + Date Nav + Notifications button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">التقويم والتنبيهات</h1>
          <div className="flex items-center gap-1 bg-surface border border-slate-200 dark:border-slate-800 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftIsoDate(selectedDate, -1))}
              aria-label="اليوم السابق"
              className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(TODAY_ISO)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-muted dark:hover:bg-strong"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(shiftIsoDate(selectedDate, 1))}
              aria-label="اليوم التالي"
              className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
          <span className="text-sm font-mono-num font-semibold text-sky-600 dark:text-sky-400">
            {selectedDate}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-slate-200 dark:border-slate-800">
            {([
              ['day', 'يومي'],
              ['week', 'أسبوعي'],
              ['month', 'شهري'],
            ] as const).map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  view === v ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setQuickModal({ date: selectedDate, startTime: '15:15', endTime: '16:00' })}
            className="h-9 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>مهمة على هذا اليوم</span>
          </button>

          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-medium flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5 text-sky-500" />
            <span>مركز التنبيهات وTray</span>
          </button>
        </div>
      </div>

      {/* Source Filters Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          ['tasks', 'المهام'],
          ['google_calendar', 'Google Calendar (قراءة فقط)'],
          ['event', 'المواعيد'],
          ['followup', 'المتابعات'],
          ['birthday', 'أعياد الميلاد'],
          ['bill', 'الفواتير'],
          ['srs', 'البطاقات'],
        ] as [SourceFilter, string][]).map(([src, label]) => {
          const active = enabledSources.includes(src);
          return (
            <button
              key={src}
              type="button"
              onClick={() => toggleSource(src)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                active
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                  : 'bg-surface border-slate-200 dark:border-slate-800 text-slate-500'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* DAY VIEW — Continuous 15-Minute (Quarter-Hour) Drag-to-Select, Move & Resize Grid */}
      {view === 'day' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface overflow-hidden">
            {/* All-Day Strip */}
            <div className="p-3.5 bg-subtle border-b border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-semibold">أحداث اليوم الكامل</span>
                <span className="text-sky-600 dark:text-sky-400 font-medium">
                  دقة ربع ساعة (15 دقيقة): اسحب على الشبكة أو حرّك/وسّع أي مهمة من :15 أو :30 أو :45
                </span>
              </div>
              {dayAllDay.length === 0 ? (
                <div className="text-xs text-slate-400">لا توجد أحداث ليوم كامل في هذا التاريخ.</div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {dayAllDay.map((it) => (
                    <div
                      key={it.id}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5"
                      style={{ backgroundColor: it.color }}
                    >
                      {it.readOnly && <Lock className="w-3 h-3 opacity-85" />}
                      <span>{it.title}</span>
                      <span className="opacity-80 text-[10px]">· {it.sourceLabel}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Snap Readout Bar */}
            <div className="px-3.5 py-1.5 bg-surface dark:bg-subtle border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>مقياس الشبكة: 15 دقيقة (:00 · :15 · :30 · :45)</span>
              <span className="font-mono-num font-semibold text-sky-600 dark:text-sky-400">
                {createSelectionPreview
                  ? `تحديد: ${createSelectionPreview.startTime} — ${createSelectionPreview.endTime} (${createSelectionPreview.durationMinutes} د)`
                  : dragState && (dragState.kind === 'move' || dragState.kind === 'resize')
                    ? `الوقت الجديد: ${dragState.previewStart} — ${dragState.previewEnd}`
                    : hoverTimeLabel
                      ? `المؤشر عند: ${hoverTimeLabel}`
                      : 'مرّر أو اسحب للتحديد بدقة ربع ساعة'}
              </span>
            </div>

            {/* Continuous 15-Minute Timeline Canvas */}
            <div className="flex select-none">
              {/* Hour Labels Gutter */}
              <div className="w-16 shrink-0 border-l border-slate-200/80 dark:border-slate-800 bg-subtle/50 dark:bg-inset">
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="relative px-2 pt-1 text-[11px] font-mono-num text-slate-400 border-b border-slate-100 dark:border-slate-800/80"
                  >
                    <span dir="ltr" className="inline-block">{String(hour).padStart(2, '0')}:00</span>
                    <span dir="ltr" className="absolute bottom-[50%] translate-y-1/2 left-2 text-[9px] text-slate-400/60">
                      :30
                    </span>
                  </div>
                ))}
              </div>

              {/* Interactive Timeline Track (touch-none while dragging for smooth pointer capture) */}
              <div
                ref={timelineRef}
                onPointerDown={handleTimelinePointerDown}
                onPointerMove={handleTimelinePointerMove}
                onPointerUp={handleTimelinePointerUp}
                onPointerLeave={() => {
                  if (!dragState) setHoverTimeLabel(null);
                }}
                style={{ height: `${TOTAL_TIMELINE_HEIGHT}px` }}
                className="relative flex-1 touch-none cursor-crosshair bg-surface"
                aria-label="شبكة اليوم بدقة 15 دقيقة"
              >
                {/* Background Hour + Quarter-Hour Guide Lines */}
                {HOURS.map((hour, idx) => (
                  <div
                    key={hour}
                    style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                    className="absolute inset-x-0 border-b border-slate-200/70 dark:border-slate-800/80 pointer-events-none"
                  >
                    {/* :15 subtle tick */}
                    <div
                      style={{ top: '25%' }}
                      className="absolute inset-x-0 border-t border-dotted border-slate-200/40 dark:border-slate-800/40"
                    />
                    {/* :30 dashed half-hour guideline */}
                    <div
                      style={{ top: '50%' }}
                      className="absolute inset-x-0 border-t border-dashed border-slate-200/90 dark:border-slate-700/60"
                    />
                    {/* :45 subtle tick */}
                    <div
                      style={{ top: '75%' }}
                      className="absolute inset-x-0 border-t border-dotted border-slate-200/40 dark:border-slate-800/40"
                    />
                  </div>
                ))}

                {/* Live Drag-to-Create Quarter-Hour Selection Block */}
                {createSelectionPreview && (
                  <div
                    style={{
                      top: `${((createSelectionPreview.startMinutes - DAY_START_MIN) / 60) * HOUR_HEIGHT}px`,
                      height: `${Math.max(16, (createSelectionPreview.durationMinutes / 60) * HOUR_HEIGHT)}px`,
                    }}
                    className="absolute inset-x-2 z-20 rounded-xl bg-sky-500/25 border-2 border-sky-500 px-3 py-1 flex items-center justify-between text-xs font-mono-num font-bold text-sky-900 dark:text-sky-100 pointer-events-none shadow-md"
                  >
                    <span>مهمة جديدة</span>
                    <span>
                      {createSelectionPreview.startTime} — {createSelectionPreview.endTime}
                    </span>
                  </div>
                )}

                {/* Timed Events & Draggable/Resizable Tasks */}
                {dayTimed.map((it) => {
                  const isBeingDragged =
                    dragState &&
                    (dragState.kind === 'move' || dragState.kind === 'resize') &&
                    dragState.taskId === it.taskId;
                  const startStr = isBeingDragged ? dragState.previewStart : it.startTime!;
                  const endStr = isBeingDragged
                    ? dragState.previewEnd
                    : it.endTime ?? minutesToTime(timeToMinutes(it.startTime!) + 60);

                  const startMin = Math.max(DAY_START_MIN, timeToMinutes(startStr));
                  const endMin = Math.min(DAY_END_MIN, Math.max(startMin + 15, timeToMinutes(endStr)));
                  const topPx = ((startMin - DAY_START_MIN) / 60) * HOUR_HEIGHT;
                  const heightPx = Math.max(30, ((endMin - startMin) / 60) * HOUR_HEIGHT);
                  const compact = heightPx < 54;
                  const editable = Boolean(it.taskId && !it.readOnly);

                  return (
                    <div
                      key={it.id}
                      onPointerDown={(e) => {
                        if (editable && it.taskId) {
                          startTaskDrag(e, it.taskId, startStr, endStr, 'move');
                        } else {
                          e.stopPropagation();
                        }
                      }}
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        backgroundColor: isBeingDragged ? `${it.color}38` : `${it.color}20`,
                        borderColor: isBeingDragged ? it.color : `${it.color}70`,
                      }}
                      className={`absolute inset-x-2 rounded-xl border px-3 py-1.5 flex flex-col justify-between overflow-hidden transition-shadow ${
                        isBeingDragged ? 'z-30 shadow-xl ring-2 ring-sky-400' : 'z-10'
                      } ${editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                            {it.readOnly && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                            <span className="truncate">{it.title}</span>
                          </div>
                          {!compact && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-num mt-0.5">
                              {startStr} — {endStr} · {it.sourceLabel}
                              {it.readOnly ? ' (قراءة فقط)' : ''}
                            </div>
                          )}
                        </div>

                        {editable && it.taskId && (
                          <div
                            onPointerDown={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 shrink-0"
                          >
                            <button
                              type="button"
                              onClick={() => shiftSelectedTask(it.taskId!, startStr, endStr, -15, 'move')}
                              title="تقديم 15 دقيقة"
                              className="px-1.5 py-0.5 rounded bg-surface/85 dark:bg-slate-900/85 border border-slate-300 dark:border-slate-700 text-[10px] font-mono-num hover:border-sky-500"
                            >
                              -15د
                            </button>
                            <button
                              type="button"
                              onClick={() => shiftSelectedTask(it.taskId!, startStr, endStr, 15, 'move')}
                              title="تأخير 15 دقيقة"
                              className="px-1.5 py-0.5 rounded bg-surface/85 dark:bg-slate-900/85 border border-slate-300 dark:border-slate-700 text-[10px] font-mono-num hover:border-sky-500"
                            >
                              +15د
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToApp('tasks', { focusItemId: it.taskId })}
                              className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-semibold"
                            >
                              فتح
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Bottom Quarter-Hour Resize Handle */}
                      {editable && it.taskId && (
                        <div
                          onPointerDown={(e) => startTaskDrag(e, it.taskId!, startStr, endStr, 'resize')}
                          title="اسحب لتغيير المدة بدقة 15 دقيقة"
                          aria-label={`تغيير مدة ${it.title} بدقة 15 دقيقة`}
                          className="h-3 -mx-3 -mb-1.5 flex items-center justify-center cursor-ns-resize hover:bg-sky-500/20 text-slate-400 hover:text-sky-500"
                        >
                          <GripHorizontal className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Panel: Explicit 15-Minute Time Fields Editor */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-500" />
              <span>تعديل أوقات مهام {selectedDate}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يمكنك السحب بدقة ربع ساعة (:15 / :30 / :45) على الشبكة أو التعديل الرقمي المباشر هنا، ويُحفظ فورًا في المهام.
            </p>
            <div className="space-y-3">
              {tasks
                .filter((t) => !t.deletedAt && t.dueDate === selectedDate)
                .map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="space-y-0.5">
                        <span className="text-[11px] text-slate-500">البداية</span>
                        <TimeField aria-label="بداية المهمة"
                          step={900}
                          value={t.startTime ?? '10:00'}
                          onValueChange={selectedValue => adjustTaskTime(t.id, selectedValue, t.endTime ?? '11:00')}
                          className="w-full h-8 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700 font-mono-num"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span className="text-[11px] text-slate-500">النهاية</span>
                        <TimeField aria-label="نهاية المهمة"
                          step={900}
                          value={t.endTime ?? '11:00'}
                          onValueChange={selectedValue => adjustTaskTime(t.id, t.startTime ?? '10:00', selectedValue)}
                          className="w-full h-8 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700 font-mono-num"
                        />
                      </label>
                    </div>
                    {t.startTime && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            shiftSelectedTask(
                              t.id,
                              t.startTime!,
                              t.endTime ?? minutesToTime(timeToMinutes(t.startTime!) + 60),
                              15,
                              'move'
                            )
                          }
                          className="px-2 py-1 rounded-md bg-surface border border-slate-200 dark:border-slate-700 hover:border-sky-500"
                        >
                          تحريك +15د
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            shiftSelectedTask(
                              t.id,
                              t.startTime!,
                              t.endTime ?? minutesToTime(timeToMinutes(t.startTime!) + 60),
                              15,
                              'resize'
                            )
                          }
                          className="px-2 py-1 rounded-md bg-surface border border-slate-200 dark:border-slate-700 hover:border-sky-500"
                        >
                          تمديد +15د
                        </button>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </aside>
        </div>
      )}

      {/* WEEK VIEW */}
      {view === 'week' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((day, idx) => {
            const items = allItems.filter((it) => it.date === day);
            const isToday = day === TODAY_ISO;
            return (
              <div
                key={day}
                onDoubleClick={() => setQuickModal({ date: day, startTime: '11:15', endTime: '12:00' })}
                className={`rounded-2xl border p-3 min-h-[220px] flex flex-col gap-2 ${
                  isToday
                    ? 'border-sky-500 bg-sky-500/8'
                    : 'border-slate-200 dark:border-slate-800 bg-surface'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500">{WEEKDAY_AR[idx % 7]}</div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(day);
                        setView('day');
                      }}
                      className="text-sm font-bold font-mono-num hover:text-sky-500"
                    >
                      {day.slice(8)}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickModal({ date: day, startTime: '11:15', endTime: '12:00' })}
                    aria-label={`إضافة مهمة ليوم ${day}`}
                    className="w-7 h-7 rounded-lg hover:bg-strong/70 dark:hover:bg-strong flex items-center justify-center text-slate-500"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5 flex-1">
                  {items.map((it) => (
                    <div
                      key={it.id}
                      className="p-2 rounded-lg text-[11px] font-medium text-white leading-snug"
                      style={{ backgroundColor: it.color }}
                    >
                      <div className="truncate">{it.title}</div>
                      {it.startTime && <div className="font-mono-num opacity-85">{it.startTime}</div>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW (Double-click day or tap + button to quick-add task) */}
      {view === 'month' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>اضغط مرتين على أي يوم (أو زر + على الموبايل) لإضافة مهمة سريعة على ذلك التاريخ</span>
            <span className="font-mono-num">نوفمبر — ديسمبر 2026</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {monthDays.map((day) => {
              const items = allItems.filter((it) => it.date === day);
              const isToday = day === TODAY_ISO;
              return (
                <div
                  key={day}
                  onDoubleClick={() => setQuickModal({ date: day })}
                  className={`min-h-[104px] p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 transition-colors ${
                    isToday
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200/80 dark:border-slate-800 bg-subtle/50 dark:bg-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(day);
                        setView('day');
                      }}
                      className={`text-xs font-mono-num font-bold ${
                        isToday ? 'text-sky-600 dark:text-sky-400' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {day.slice(5)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickModal({ date: day })}
                      aria-label={`مهمة سريعة ليوم ${day}`}
                      className="w-6 h-6 rounded-md hover:bg-strong dark:hover:bg-strong flex items-center justify-center text-slate-400 hover:text-sky-500"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    {items.slice(0, 2).map((it) => (
                      <div
                        key={it.id}
                        className="px-1.5 py-0.5 rounded text-[10px] text-white truncate"
                        style={{ backgroundColor: it.color }}
                      >
                        {it.title}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[10px] text-slate-500 font-mono-num">+{items.length - 2} أخرى</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {calendarEvents.some(event => event.date === selectedDate && event.source === 'event' && !event.readOnly) && (
        <section className="rounded-2xl border border-slate-500/25 bg-surface p-4 space-y-2">
          <h2 className="font-bold text-sm">مواعيد التطبيق · {selectedDate}</h2>
          {calendarEvents.filter(event => event.date === selectedDate && event.source === 'event' && !event.readOnly).map(event => (
            <div key={event.id} className="flex items-center justify-between gap-2 rounded-xl bg-raised px-3 text-sm">
              <div dir="auto">{event.title} <span className="text-xs text-slate-500">{event.startTime}</span></div>
              <RecordEditButton kind="calendarEvents" id={event.id} label={event.title}
                fields={[{ name: 'title', label: 'عنوان الموعد', value: event.title, required: true },
                  { name: 'date', label: 'التاريخ', value: event.date, type: 'date', required: true },
                  { name: 'location', label: 'المكان', value: event.location ?? '' }]}
                save={value => vault.update<typeof event>('calendarEvents', rows => rows.map(row => row.id === event.id
                  ? { ...row, title: value('title'), date: value('date'), location: value('location') || undefined } : row), [])} />
            </div>
          ))}
        </section>
      )}

      {/* Quick Task on Date Modal */}
      {quickModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQuickModal(null)}
        >
          <form
            onSubmit={handleQuickCreate}
            role="dialog"
            aria-modal="true"
            aria-label="إضافة مهمة سريعة على التقويم"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">{quickKind === 'task' ? 'مهمة سريعة' : 'موعد'} على {quickModal.date}</h2>
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <ThemedSelect aria-label="نوع سجل التقويم" value={quickKind} onValueChange={selectedValue => setQuickKind(selectedValue as typeof quickKind)}
              className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-inset text-xs">
              <option value="task">مهمة</option><option value="event">موعد</option>
            </ThemedSelect>
            <input
                autoFocus
                value={quickTitle}
                onChange={(e) => {
                  setQuickTitle(e.target.value);
                  setQuickErr(null);
                }}
                placeholder="عنوان المهمة..."
                className="w-full h-10 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
              />
              {quickErr && <p className="text-xs text-rose-500 mt-1">{quickErr}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">وقت البداية</span>
                <TimeField aria-label="وقت البداية"
                  step={900}
                  value={quickModal.startTime ?? ''}
                  onValueChange={selectedValue => setQuickModal({ ...quickModal, startTime: selectedValue })}
                  className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">وقت النهاية</span>
                <TimeField aria-label="وقت النهاية"
                  step={900}
                  value={quickModal.endTime ?? ''}
                  onValueChange={selectedValue => setQuickModal({ ...quickModal, endTime: selectedValue })}
                  className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuickModal(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
              >
                حفظ في التقويم والمهام
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
