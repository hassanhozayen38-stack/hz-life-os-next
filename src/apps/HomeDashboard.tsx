import { contactRelations, isFollowUpDue } from '../utils/contacts';
import React, { useMemo, useState } from 'react';
import {
  ArrowUpLeft,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Flag,
  Flame,
  FolderKanban,
  Gamepad2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Users,
} from 'lucide-react';
import { DynamicIcon } from '../components/BrandMark';
import { APP_REGISTRY } from '../data/appRegistry';
import { appFullTitle } from '../i18n';
import { useLifeOS } from '../store/LifeOSContext';
import type { AppId, PriorityLevel } from '../types/lifeos';
import {
  calculateDailyGamificationReward,
  calculateHabitMetrics,
  calculateProjectProgress,
  computeFinanceSummary,
  formatArabicDuration,
  formatCurrency,
  isHabitCompletedOnDate,
  isHabitRelapsedOnDate,
  TODAY_ISO,
  validateTaskTitle,
} from '../utils/lifeOsLogic';

const HOME_FLAG_COLORS: Record<PriorityLevel, string> = {
  urgent: 'text-red-500',
  high: 'text-orange-500',
  medium: 'text-amber-500',
  low: 'text-sky-500',
  none: 'text-slate-400',
};

const DASHBOARD_CARD_OPTIONS = [
  { id: 'tasks', label: 'مهام اليوم' },
  { id: 'calendar', label: 'مواعيد التقويم' },
  { id: 'habits', label: 'تقدّم العادات' },
  { id: 'focus', label: 'مؤقت التركيز' },
  { id: 'library', label: 'الكتب قيد القراءة' },
  { id: 'srs', label: 'بطاقات المراجعة المستحقة' },
  { id: 'projects', label: 'المشروعات النشطة' },
  { id: 'finances', label: 'الملخص المالي (مخفي افتراضيًا)' },
  { id: 'followups', label: 'المتابعات واليوميات' },
];

export function HomeDashboard() {
  const {
    variant,
    navigateToApp,
    tasks,
    addTask,
    toggleTaskComplete,
    calendarEvents,
    habits,
    toggleHabitDate,
    focusTimer,
    startPauseFocus,
    resetFocus,
    focusSessions,
    books,
    flashcards,
    reviewFlashcard,
    paraItems,
    wallets,
    transactions,
    people,
    logContactToday,
    journalEntries,
    notifications,
    settings,
    updateSettings,
  } = useLifeOS();

  const dateLabel = new Intl.DateTimeFormat('ar-EG', { dateStyle: 'full' }).format(new Date(TODAY_ISO + 'T12:00:00'));
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskErr, setQuickTaskErr] = useState<string | null>(null);
  const [customizing, setCustomizing] = useState(false);
  const [revealedCardId, setRevealedCardId] = useState<string | null>(null);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.deletedAt), [tasks]);
  const todayTasks = useMemo(
    () => activeTasks.filter((t) => t.dueDate === TODAY_ISO || (t.dueDate && t.dueDate < TODAY_ISO && t.status !== 'done')),
    [activeTasks]
  );
  const doneTodayTasks = todayTasks.filter((t) => t.status === 'done').length;
  const gamificationReward = useMemo(
    () =>
      calculateDailyGamificationReward(
        activeTasks,
        settings.taskGamification.maxRewardMinutes,
        TODAY_ISO
      ),
    [activeTasks, settings.taskGamification.maxRewardMinutes]
  );
  const activeHabits = useMemo(() => habits.filter((h) => !h.deletedAt), [habits]);
  const doneHabitsToday = activeHabits.filter((h) => isHabitCompletedOnDate(h, TODAY_ISO)).length;
  const readingBooks = useMemo(() => books.filter((b) => b.status === 'reading'), [books]);
  const dueCards = useMemo(() => flashcards.filter((c) => c.dueDate <= TODAY_ISO), [flashcards]);
  const activeProjects = useMemo(
    () => paraItems.filter((p) => p.kind === 'project' && p.status === 'active'),
    [paraItems]
  );
  const todayEvents = useMemo(() => calendarEvents.filter((e) => e.date === TODAY_ISO), [calendarEvents]);
  const financeSummary = useMemo(() => computeFinanceSummary(wallets, transactions), [wallets, transactions]);
  const todayFocusMinutes = useMemo(
    () => focusSessions.filter((s) => s.date === TODAY_ISO).reduce((a, b) => a + b.durationMinutes, 0),
    [focusSessions]
  );
  const todayJournal = journalEntries.find((j) => j.date === TODAY_ISO);
  const dueFollowups = people.filter((p) => isFollowUpDue(p, TODAY_ISO));
  const upcomingNotifs = notifications.filter((n) => n.status === 'upcoming').length;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateTaskTitle(quickTaskTitle);
    if (err) {
      setQuickTaskErr(err);
      return;
    }
    addTask({ title: quickTaskTitle, dueDate: TODAY_ISO, startDate: TODAY_ISO });
    setQuickTaskTitle('');
    setQuickTaskErr(null);
  };

  const toggleCardVisibility = (cardId: string) => {
    const current = settings.visibleDashboardCards;
    const next = current.includes(cardId)
      ? current.filter((c) => c !== cardId)
      : [...current, cardId];
    updateSettings({ visibleDashboardCards: next });
  };

  const showCard = (id: string) => settings.visibleDashboardCards.includes(id);

  const timerText = `${String(Math.floor(focusTimer.secondsLeft / 60)).padStart(2, '0')}:${String(
    focusTimer.secondsLeft % 60
  ).padStart(2, '0')}`;

  // =========================================================================
  // VARIANT 2: APP LAUNCHER HOME
  // =========================================================================
  if (variant === 'app-launcher') {
    const appLiveStats: Record<AppId, string> = {
      home: 'الرئيسية',
      tasks: `${todayTasks.filter((t) => t.status !== 'done').length} متبقية اليوم`,
      calendar: `${todayEvents.length} مواعيد اليوم`,
      para: `${activeProjects.length} مشاريع نشطة`,
      habits: `${doneHabitsToday}/${activeHabits.length} مكتملة اليوم`,
      focus: `${todayFocusMinutes} د تركيز اليوم`,
      library: `${readingBooks.length} كتب قيد القراءة`,
      knowledge: `${dueCards.length} بطاقات مستحقة`,
      finances: formatCurrency(financeSummary.totalBalance, settings.privacyHidden),
      relationships: `${dueFollowups.length} متابعة مستحقة`,
      journal: todayJournal ? `المزاج: ${todayJournal.mood}` : 'لم يُكتب اليوم بعد',
      settings: 'Google Drive · Markdown',
    };

    return (
      <div className="space-y-7">
        {/* Concise Today Summary Strip */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                {dateLabel} · مشغّل تطبيقات HZ Life OS
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
                ملخص يومك والتطبيقات
              </h1>
            </div>
            <form onSubmit={handleQuickAdd} className="flex items-center gap-2 w-full md:w-96">
              <input
                value={quickTaskTitle}
                onChange={(e) => {
                  setQuickTaskTitle(e.target.value);
                  setQuickTaskErr(null);
                }}
                placeholder="أضف مهمة سريعة لليوم واضغط Enter..."
                aria-label="إضافة مهمة سريعة لليوم"
                className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                إضافة
              </button>
            </form>
          </div>
          {quickTaskErr && <p className="text-xs text-rose-500">{quickTaskErr}</p>}

          {/* 4-column Today Glance Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigateToApp('tasks')}
              className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-sky-500/50 text-right transition-colors"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">مهام اليوم</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-1">
                {doneTodayTasks} / {todayTasks.length}
              </div>
              <div className="text-xs text-sky-600 dark:text-sky-400 mt-1">فتح المهام ←</div>
            </button>

            <button
              type="button"
              onClick={() => navigateToApp('habits')}
              className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-emerald-500/50 text-right transition-colors"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">العادات اليومية</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-1">
                {doneHabitsToday} / {activeHabits.length}
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">فتح العادات ←</div>
            </button>

            <button
              type="button"
              onClick={() => navigateToApp('knowledge')}
              className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-violet-500/50 text-right transition-colors"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">بطاقات مستحقة</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-1">
                {dueCards.length} بطاقات
              </div>
              <div className="text-xs text-violet-600 dark:text-violet-400 mt-1">بدء المراجعة ←</div>
            </button>

            <button
              type="button"
              onClick={() => navigateToApp('finances')}
              className="p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-teal-500/50 text-right transition-colors"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">صافي الرصيد المدرج</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white mt-1">
                {formatCurrency(financeSummary.totalBalance, settings.privacyHidden)}
              </div>
              <div className="text-xs text-teal-600 dark:text-teal-400 mt-1">
                {settings.privacyHidden ? 'مخفي للخصوصية' : 'فتح الماليات ←'}
              </div>
            </button>
          </div>
        </section>

        {/* Visual App Launcher Grid — Signature of Variant 2 */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">التطبيقات المستقلة</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              يُفتح كل تطبيق في مساحة مركّزة بزر رجوع للرئيسية
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {APP_REGISTRY.filter((a) => a.id !== 'home').map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => navigateToApp(app.id)}
                className="group p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface hover:border-sky-500/60 text-right flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-sm shrink-0"
                    style={{ backgroundColor: app.accent }}
                  >
                    <DynamicIcon name={app.iconName} className="w-6 h-6" />
                  </div>
                  <ArrowUpLeft className="w-4 h-4 text-slate-400 group-hover:text-sky-500 transition-colors" />
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{app.nameAr}</h3>
                    <span className="text-[11px] font-display text-slate-400">{app.nameEn}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{app.shortDesc}</p>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-xs font-semibold font-mono-num text-sky-700 dark:text-sky-300">
                    {appLiveStats[app.id]}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 3: TODAY WORKSPACE (Action-First Inline Execution)
  // =========================================================================
  if (variant === 'today-workspace') {
    const firstDueCard = dueCards[0];
    const isCardFlipped = firstDueCard && revealedCardId === firstDueCard.id;

    return (
      <div className="space-y-6">
        {/* Top Workspace Header + Quick Execute Bar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
              {dateLabel} · مساحة عمل اليوم المباشرة
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
              نفّذ يومك من هنا مباشرة
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              أكمل المهام، سجّل العادات، شغّل مؤقت التركيز وراجع بطاقاتك من مكانها — وافتح أي تطبيق كامل مع حفظ سياق العودة.
            </p>
          </div>

          <form onSubmit={handleQuickAdd} className="flex items-center gap-2 w-full lg:w-[420px]">
            <input
              value={quickTaskTitle}
              onChange={(e) => {
                setQuickTaskTitle(e.target.value);
                setQuickTaskErr(null);
              }}
              placeholder="مهمة فورية لليوم... اضغط Enter"
              aria-label="مهمة فورية لليوم"
              className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
            >
              إضافة
            </button>
          </form>
        </section>
        {quickTaskErr && <p className="text-xs text-rose-500">{quickTaskErr}</p>}

        {/* Main 2-Column Action Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Primary Column (7 cols): Immediate Actions — Tasks & Habits */}
          <div className="lg:col-span-7 space-y-5">
            {/* Immediate Action Block: Today's Tasks */}
            <section className="rounded-2xl border border-sky-500/25 bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">إجراء فوري</span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    مهام اليوم ({doneTodayTasks}/{todayTasks.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToApp('tasks', { fromContext: 'العودة لمساحة اليوم' })}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                >
                  <span>فتح تطبيق المهام الكامل</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {todayTasks.map((task) => {
                  const isDone = task.status === 'done';
                  const project = paraItems.find((p) => p.id === task.projectId);
                  return (
                    <div key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTaskComplete(task.id)}
                          aria-label={isDone ? `إعادة فتح ${task.title}` : `إكمال ${task.title}`}
                          className="mt-0.5 text-sky-500 hover:scale-105 transition-transform shrink-0"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-400 hover:text-sky-500" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              navigateToApp('tasks', { focusItemId: task.id, fromContext: 'العودة لمساحة اليوم' })
                            }
                            className={`text-sm font-medium text-right hover:text-sky-500 transition-colors ${
                              isDone ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </button>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {task.startTime && <span className="font-mono-num">{task.startTime}</span>}
                            {project && (
                              <>
                                <span>·</span>
                                <span className="truncate">{project.title}</span>
                              </>
                            )}
                            {task.dueDate && task.dueDate < TODAY_ISO && !isDone && (
                              <>
                                <span>·</span>
                                <span className="text-rose-500 font-medium">متأخرة</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Immediate Action Block: Today's Habits */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">إجراء فوري</span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    عادات اليوم ({doneHabitsToday}/{activeHabits.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToApp('habits', { fromContext: 'العودة لمساحة اليوم' })}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                >
                  <span>الشبكة التاريخية والتقارير</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeHabits.map((h) => {
                  const done = isHabitCompletedOnDate(h, TODAY_ISO);
                  const relapsed = isHabitRelapsedOnDate(h, TODAY_ISO);
                  const metrics = calculateHabitMetrics(h, TODAY_ISO);
                  const val = h.logs[TODAY_ISO];
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHabitDate(h.id, TODAY_ISO)}
                      className="p-3.5 rounded-xl text-right flex items-center justify-between gap-3 transition-transform active:scale-[0.99] border"
                      style={{
                        backgroundColor: relapsed ? 'rgba(225,29,72,0.12)' : done ? `${h.color}22` : undefined,
                        borderColor: relapsed ? 'rgba(225,29,72,0.55)' : done ? `${h.color}88` : 'rgba(148,163,184,0.2)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: h.color }}
                        >
                          <DynamicIcon name={h.iconName} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {h.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                            {h.type === 'avoid'
                              ? relapsed
                                ? 'انتكاسة اليوم · اضغط للتراجع'
                                : `امتناع تلقائي · سلسلة ${metrics.streak} أيام`
                              : h.type === 'quantity'
                                ? `${typeof val === 'number' ? val : 0} / ${h.target} ${h.unit}`
                                : `سلسلة ${metrics.streak} أيام`}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                          relapsed
                            ? 'bg-rose-500 text-white'
                            : done
                              ? 'bg-emerald-500 text-white'
                              : 'bg-muted dark:bg-strong text-slate-400'
                        }`}
                      >
                        {relapsed ? '✕' : <Check className="w-4 h-4" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Secondary Column (5 cols): Live Focus Timer + Inline SRS Card + Contextual Reports */}
          <div className="lg:col-span-5 space-y-5">
            {/* Inline Pomodoro Action */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">تركيز مباشر</span>
                  <h2 className="text-base font-bold">مؤقت Pomodoro</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToApp('focus', { fromContext: 'العودة لمساحة اليوم' })}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  فتح شاشة التركيز الكاملة
                </button>
              </div>

              <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="text-3xl font-bold font-mono-num text-slate-900 dark:text-white">{timerText}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    اليوم: {todayFocusMinutes} دقيقة · الجولة {focusTimer.round}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={startPauseFocus}
                    className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    {focusTimer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{focusTimer.running ? 'إيقاف مؤقت' : 'ابدأ التركيز'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetFocus}
                    aria-label="إعادة ضبط المؤقت"
                    className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-muted dark:hover:bg-strong"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </section>

            {/* Inline Spaced Repetition Review Card */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400">مراجعة من مكانها</span>
                  <h2 className="text-base font-bold">بطاقة مستحقة ({dueCards.length})</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToApp('knowledge', { fromContext: 'العودة لمساحة اليوم' })}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  كل المجموعات
                </button>
              </div>

              {firstDueCard ? (
                <div className="p-4 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{firstDueCard.deck}</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">{firstDueCard.front}</div>
                  {firstDueCard.pronunciation && (
                    <div className="text-xs font-mono text-slate-500" dir="ltr">
                      {firstDueCard.pronunciation}
                    </div>
                  )}

                  {isCardFlipped ? (
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="text-sm text-sky-700 dark:text-sky-300 font-medium">{firstDueCard.back}</div>
                      {firstDueCard.example && (
                        <div className="text-xs text-slate-500 italic" dir="ltr">
                          {firstDueCard.example}
                        </div>
                      )}
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        {([
                          ['again', 'نسيت', 'bg-rose-500/15 text-rose-600 dark:text-rose-300'],
                          ['hard', 'صعب', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
                          ['good', 'جيد', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
                          ['easy', 'سهل', 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'],
                        ] as const).map(([r, label, cls]) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              reviewFlashcard(firstDueCard.id, r);
                              setRevealedCardId(null);
                            }}
                            className={`py-2 rounded-lg text-xs font-semibold ${cls}`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRevealedCardId(firstDueCard.id)}
                      className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                    >
                      كشف الإجابة
                    </button>
                  )}
                </div>
              ) : (
                <div className="py-6 text-center text-sm text-emerald-600 dark:text-emerald-400">
                  أنهيت جميع البطاقات المستحقة لليوم.
                </div>
              )}
            </section>

            {/* Quick Contextual Links to Full Reports (Calendar, Library, Finances, PARA) */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-muted/70 dark:bg-subtle p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                التقارير والمتابعة التفصيلية
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateToApp('calendar', { fromContext: 'العودة لمساحة اليوم' })}
                  className="p-3 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 text-right"
                >
                  <div className="text-xs text-slate-500">التقويم</div>
                  <div className="text-sm font-bold mt-0.5">{todayEvents.length} مواعيد اليوم</div>
                </button>
                <button
                  type="button"
                  onClick={() => navigateToApp('library', { fromContext: 'العودة لمساحة اليوم' })}
                  className="p-3 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 text-right"
                >
                  <div className="text-xs text-slate-500">مكتبتي</div>
                  <div className="text-sm font-bold mt-0.5 truncate">{readingBooks[0]?.title ?? 'رف الكتب'}</div>
                </button>
                <button
                  type="button"
                  onClick={() => navigateToApp('para', { fromContext: 'العودة لمساحة اليوم' })}
                  className="p-3 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 text-right"
                >
                  <div className="text-xs text-slate-500">PARA</div>
                  <div className="text-sm font-bold mt-0.5">{activeProjects.length} مشاريع نشطة</div>
                </button>
                <button
                  type="button"
                  onClick={() => navigateToApp('finances', { fromContext: 'العودة لمساحة اليوم' })}
                  className="p-3 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 hover:border-sky-500/50 text-right"
                >
                  <div className="text-xs text-slate-500">الماليات</div>
                  <div className="text-sm font-bold font-mono-num mt-0.5">
                    {formatCurrency(financeSummary.totalBalance, settings.privacyHidden)}
                  </div>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VARIANT 1: FAVORITES DOCK DASHBOARD ("مساحتي اليوم")
  // =========================================================================
  const lang = settings.language === 'en' ? 'en' : 'ar';
  const en = lang === 'en';
  return (
    <div className="space-y-6">
      {/* Header Row with Date, Quick Add, and Customize Cards button */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
            {dateLabel} · {en ? `${upcomingNotifs} upcoming alerts` : `${upcomingNotifs} تنبيهات قادمة`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
            {en ? 'My Space Today' : 'مساحتي اليوم'}
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
          <form onSubmit={handleQuickAdd} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              value={quickTaskTitle}
              onChange={(e) => {
                setQuickTaskTitle(e.target.value);
                setQuickTaskErr(null);
              }}
              placeholder={en ? 'Quick add a task for today (Enter)...' : 'إضافة مهمة سريعة لليوم (Enter)...'}
              aria-label={en ? 'Quick add a task for today' : 'إضافة مهمة سريعة لليوم'}
              className="flex-1 min-w-0 sm:w-72 h-10 px-3.5 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 text-sm outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="h-10 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{en ? 'Add' : 'أضف'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className={`h-10 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 ${
              customizing
                ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-800 bg-surface text-slate-700 dark:text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{en ? 'Customize Cards' : 'تخصيص البطاقات'}</span>
          </button>
        </div>
      </section>
      {quickTaskErr && <p className="text-xs text-rose-500">{quickTaskErr}</p>}

      {/* Dashboard Card Customizer Panel */}
      {customizing && (
        <section className="p-4 rounded-2xl border border-sky-500/35 bg-sky-500/5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{en ? 'Choose cards shown on Today' : 'اختر البطاقات الظاهرة في «مساحتي اليوم»'}</span>
            <button
              type="button"
              onClick={() => setCustomizing(false)}
              className="text-xs text-sky-600 dark:text-sky-400 font-semibold"
            >
              {en ? 'Done' : 'تم'}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {DASHBOARD_CARD_OPTIONS.map((opt) => {
              const active = showCard(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleCardVisibility(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-surface border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick App Shortcuts Row */}
      <section aria-label={en ? 'Core App Shortcuts' : 'اختصارات التطبيقات الأساسية'} className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        {(['tasks', 'calendar', 'para', 'focus', 'knowledge', 'finances'] as AppId[]).map((appId) => {
          const meta = APP_REGISTRY.find((a) => a.id === appId)!;
          return (
            <button
              key={appId}
              type="button"
              onClick={() => navigateToApp(appId)}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface hover:border-sky-500/50 flex items-center gap-2.5 transition-colors"
            >
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: meta.accent }}
              >
                <DynamicIcon name={meta.iconName} className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{appFullTitle(meta, lang)}</span>
            </button>
          );
        })}
      </section>

      {/* SECTION A: Immediate Action Cards (Clear visual distinction: bright border accent & action buttons) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-sky-600 dark:text-sky-400">{en ? 'Immediate Actions for Today' : 'إجراءات فورية لليوم'}</h2>
          <span className="text-xs text-slate-500">{en ? 'Actionable directly from Home' : 'يمكن تنفيذها مباشرة من الرئيسية'}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Today's Tasks */}
          {showCard('tasks') && (
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-500" />
                    <span>{en ? "Today's Tasks" : 'مهام اليوم'}</span>
                    <span className="text-xs font-mono-num text-slate-500">
                      ({doneTodayTasks}/{todayTasks.length})
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigateToApp('tasks')}
                    className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {en ? 'View All' : 'عرض الكل'}
                  </button>
                </div>

                <div className="space-y-2">
                  {todayTasks.slice(0, 4).map((t) => {
                    const done = t.status === 'done';
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-subtle"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleTaskComplete(t.id)}
                            aria-label={done ? `إعادة فتح ${t.title}` : `إكمال ${t.title}`}
                            className="shrink-0"
                          >
                            {done ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-400 hover:text-sky-500" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateToApp('tasks', { focusItemId: t.id })}
                            className={`text-sm text-right truncate ${
                              done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100 font-medium'
                            }`}
                          >
                            {t.title}
                          </button>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {t.priority !== 'none' && (
                            <Flag
                              className={`w-3.5 h-3.5 ${HOME_FLAG_COLORS[t.priority]}`}
                              fill="currentColor"
                            />
                          )}
                          {t.startTime && (
                            <span className="text-xs font-mono-num text-slate-500">{t.startTime}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {settings.taskGamification.enabled && (
                <button
                  type="button"
                  onClick={() => navigateToApp('tasks')}
                  className="w-full p-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 hover:border-violet-500/50 text-right space-y-1.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-violet-700 dark:text-violet-300 flex items-center gap-1.5 truncate">
                      <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{settings.taskGamification.rewardTitle}</span>
                    </span>
                    <span className="font-mono-num font-bold text-violet-700 dark:text-violet-300 shrink-0">
                      {formatArabicDuration(gamificationReward.earnedMinutes)} /{' '}
                      {formatArabicDuration(gamificationReward.maxRewardMinutes)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-violet-500/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-500 transition-all"
                      style={{ width: `${gamificationReward.weightedPercent}%` }}
                    />
                  </div>
                </button>
              )}
            </section>
          )}

          {/* Habits Progress */}
          {showCard('habits') && (
            <section className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Flame className="w-4 h-4 text-emerald-500" />
                    <span>تقدّم العادات</span>
                    <span className="text-xs font-mono-num text-slate-500">
                      ({doneHabitsToday}/{activeHabits.length})
                    </span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigateToApp('habits')}
                    className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    التفاصيل
                  </button>
                </div>

                <div className="space-y-2">
                  {activeHabits.slice(0, 4).map((h) => {
                    const done = isHabitCompletedOnDate(h, TODAY_ISO);
                    const relapsed = isHabitRelapsedOnDate(h, TODAY_ISO);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleHabitDate(h.id, TODAY_ISO)}
                        className="w-full p-2.5 rounded-xl flex items-center justify-between gap-2 text-right transition-colors border"
                        style={{
                          backgroundColor: relapsed ? 'rgba(225,29,72,0.12)' : done ? `${h.color}20` : 'transparent',
                          borderColor: relapsed ? 'rgba(225,29,72,0.55)' : done ? `${h.color}66` : 'rgba(148,163,184,0.18)',
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                            style={{ backgroundColor: h.color }}
                          >
                            <DynamicIcon name={h.iconName} className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-sm font-medium truncate">{h.title}</span>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            relapsed
                              ? 'text-rose-500'
                              : done
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {h.type === 'avoid' ? (relapsed ? 'انتكاسة ✕' : 'تلقائي ✓') : done ? 'تم ✓' : 'تسجيل'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Focus Timer Card */}
          {showCard('focus') && (
            <section className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Timer className="w-4 h-4 text-amber-500" />
                  <span>التركيز</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigateToApp('focus')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                >
                  فتح
                </button>
              </div>

              <div className="text-center py-2">
                <div className="text-4xl font-bold font-mono-num tracking-tight text-slate-900 dark:text-white">
                  {timerText}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {focusTimer.mode === 'focus' ? 'جلسة تركيز' : 'استراحة'} · {todayFocusMinutes} د اليوم
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startPauseFocus}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  {focusTimer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{focusTimer.running ? 'إيقاف مؤقت' : 'ابدأ الجلسة'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetFocus}
                  aria-label="إعادة ضبط مؤقت التركيز"
                  className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-muted dark:hover:bg-strong"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* SECTION B: Reports & Context Overview (Visually calmer surface to distinguish from Immediate Actions) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            مؤشرات وتقارير تفتح تفاصيلها
          </h2>
          <span className="text-xs text-slate-500">اضغط على أي بطاقة لفتح التطبيق الكامل</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Calendar Events */}
          {showCard('calendar') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-indigo-400" />
                  <span>مواعيد التقويم اليوم</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigateToApp('calendar')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                >
                  التقويم ←
                </button>
              </div>
              <div className="space-y-2">
                {todayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-2.5 rounded-xl bg-surface border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">{ev.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <span>{ev.allDay ? 'طوال اليوم' : `${ev.startTime} - ${ev.endTime}`}</span>
                      <span>·</span>
                      <span>{ev.calendarName ?? 'التقويم الشخصي'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Currently Reading Books */}
          {showCard('library') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-violet-400" />
                  <span>قيد القراءة الآن</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigateToApp('library')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                >
                  رف الكتب ←
                </button>
              </div>
              <div className="space-y-2.5">
                {readingBooks.map((b) => {
                  const pct = Math.round((b.currentPage / b.totalPages) * 100);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => navigateToApp('library', { focusItemId: b.id })}
                      className="w-full p-2.5 rounded-xl bg-surface border border-slate-200/70 dark:border-slate-800 hover:border-violet-500/50 flex items-center gap-3 text-right transition-colors"
                    >
                      {b.coverImage ? (
                        <img
                          src={b.coverImage}
                          alt={b.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-14 rounded-md object-cover shrink-0"
                        />
                      ) : (
                        <div
                          className="w-10 h-14 rounded-md shrink-0"
                          style={{ backgroundColor: b.coverColor }}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{b.title}</div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          ص {b.currentPage} / {b.totalPages} ({pct}%)
                        </div>
                        <div className="h-1.5 rounded-full bg-strong overflow-hidden">
                          <div className="h-full bg-violet-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active PARA Projects */}
          {showCard('projects') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-sky-400" />
                  <span>المشروعات النشطة (Projects)</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigateToApp('para')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                >
                  PARA ←
                </button>
              </div>
              <div className="space-y-2.5">
                {activeProjects.map((proj) => {
                  const prog = calculateProjectProgress(proj.id, tasks);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => navigateToApp('para', { focusItemId: proj.id })}
                      className="w-full p-2.5 rounded-xl bg-surface border border-slate-200/70 dark:border-slate-800 hover:border-sky-500/50 text-right space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {proj.title}
                        </span>
                        <span className="text-xs font-mono-num text-sky-600 dark:text-sky-400 shrink-0">
                          {prog.percent}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-strong overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full" style={{ width: `${prog.percent}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Due SRS Flashcards */}
          {showCard('srs') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-400" />
                  <span>بطاقات المراجعة المستحقة</span>
                </h3>
                <span className="text-xs font-mono-num font-bold text-purple-500">{dueCards.length} مستحقة</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                لديك بطاقات من مجموعة German B1 واقتباسات الكتب جاهزة لمراجعة سريعة اليوم.
              </p>
              <button
                type="button"
                onClick={() => navigateToApp('knowledge')}
                className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
              >
                بدء جلسة المراجعة المتباعدة
              </button>
            </section>
          )}

          {/* Privacy-Masked Finance Summary */}
          {showCard('finances') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">الملخص المالي</h3>
                <button
                  type="button"
                  onClick={() => updateSettings({ privacyHidden: !settings.privacyHidden })}
                  className="text-xs text-sky-600 dark:text-sky-400 flex items-center gap-1"
                >
                  {settings.privacyHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{settings.privacyHidden ? 'إظهار' : 'إخفاء'}</span>
                </button>
              </div>
              <div className="space-y-1">
                <div className="text-xs text-slate-500">إجمالي المحافظ المدرجة</div>
                <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
                  {formatCurrency(financeSummary.totalBalance, settings.privacyHidden)}
                </div>
                <div className="text-xs text-slate-500 font-mono-num">
                  صافي التدفق: {formatCurrency(financeSummary.netCashflow, settings.privacyHidden)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateToApp('finances')}
                className="text-xs font-semibold text-sky-600 dark:text-sky-400 text-right hover:underline"
              >
                فتح المحافظ والمعاملات ←
              </button>
            </section>
          )}

          {/* Follow-ups & Journal */}
          {showCard('followups') && (
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-subtle/70 dark:bg-subtle p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-pink-400" />
                  <span>المتابعات واليوميات</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigateToApp('journal')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
                >
                  اليوميات ←
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {dueFollowups.slice(0, 1).map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-surface border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">متابعة: {p.name}</div>
                      <div className="text-slate-500">{contactRelations(p).join("، ")}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => logContactToday(p.id)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold whitespace-nowrap"
                    >
                      تواصلت اليوم
                    </button>
                  </div>
                ))}
                {todayJournal && (
                  <button
                    type="button"
                    onClick={() => navigateToApp('journal')}
                    className="w-full p-2.5 rounded-xl bg-surface border border-slate-200/70 dark:border-slate-800 text-right"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{todayJournal.title}</div>
                    <div className="text-slate-500 mt-0.5">
                      مزاج اليوم: {todayJournal.mood} · الطاقة {todayJournal.energy}/5
                    </div>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
