import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Film,
  Flag,
  FolderKanban,
  Gamepad2,
  GanttChart,
  Kanban,
  List,
  Paperclip,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { MarkdownPreview } from '../components/BrandMark';
import { useLifeOS } from '../store/LifeOSContext';
import type { PriorityLevel, RewardActivityKind, TaskItem, TaskStatus } from '../types/lifeos';
import {
  calculateDailyGamificationReward,
  calculateProjectProgress,
  formatArabicDuration,
  getTaskDurationMinutes,
  TASK_FLAG_WEIGHTS,
  TODAY_ISO,
  validateTaskTitle,
} from '../utils/lifeOsLogic';

type FilterId = 'today' | 'upcoming' | 'inbox' | 'overdue' | 'completed' | 'all';
type ViewMode = 'list' | 'kanban' | 'timeline';

interface FlagMeta {
  id: PriorityLevel;
  label: string;
  shortLabel: string;
  color: string;
  badgeBg: string;
  borderColor: string;
  filled: boolean;
  weight: number;
}

const FLAG_ORDER: PriorityLevel[] = ['urgent', 'high', 'medium', 'low', 'none'];

const FLAG_META: Record<PriorityLevel, FlagMeta> = {
  urgent: {
    id: 'urgent',
    label: 'عاجل',
    shortLabel: 'عاجل',
    color: 'text-red-500',
    badgeBg: 'bg-red-500/12 text-red-600 dark:text-red-400',
    borderColor: 'border-red-500/40',
    filled: true,
    weight: TASK_FLAG_WEIGHTS.urgent,
  },
  high: {
    id: 'high',
    label: 'عالية',
    shortLabel: 'عالية',
    color: 'text-orange-500',
    badgeBg: 'bg-orange-500/12 text-orange-600 dark:text-orange-400',
    borderColor: 'border-orange-500/40',
    filled: true,
    weight: TASK_FLAG_WEIGHTS.high,
  },
  medium: {
    id: 'medium',
    label: 'متوسطة',
    shortLabel: 'متوسطة',
    color: 'text-amber-500',
    badgeBg: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
    borderColor: 'border-amber-500/40',
    filled: true,
    weight: TASK_FLAG_WEIGHTS.medium,
  },
  low: {
    id: 'low',
    label: 'منخفضة',
    shortLabel: 'منخفضة',
    color: 'text-sky-500',
    badgeBg: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
    borderColor: 'border-sky-500/40',
    filled: true,
    weight: TASK_FLAG_WEIGHTS.low,
  },
  none: {
    id: 'none',
    label: 'بدون فلاج',
    shortLabel: 'عادي',
    color: 'text-slate-400',
    badgeBg: 'bg-slate-500/10 text-slate-500 dark:text-slate-400',
    borderColor: 'border-slate-300 dark:border-slate-700',
    filled: false,
    weight: TASK_FLAG_WEIGHTS.none,
  },
};

const DURATION_PRESETS = [
  { minutes: 15, label: '15 د' },
  { minutes: 30, label: '30 د' },
  { minutes: 45, label: '45 د' },
  { minutes: 60, label: 'ساعة' },
  { minutes: 90, label: '1.5 س' },
  { minutes: 120, label: 'ساعتان' },
];

const REWARD_DURATION_PRESETS = [
  { minutes: 30, label: '30 د' },
  { minutes: 60, label: 'ساعة' },
  { minutes: 90, label: 'ساعة ونصف' },
  { minutes: 120, label: 'ساعتان' },
  { minutes: 180, label: '3 ساعات' },
];

const REWARD_KINDS: {
  id: RewardActivityKind;
  label: string;
  defaultTitle: string;
  Icon: typeof Gamepad2;
}[] = [
  { id: 'gaming', label: 'فيديو جيمز', defaultTitle: 'جلسة ألعاب فيديو مسائية', Icon: Gamepad2 },
  { id: 'movie', label: 'أفلام', defaultTitle: 'مشاهدة فيلم سهرة', Icon: Film },
  { id: 'series', label: 'مسلسل', defaultTitle: 'حلقات مسلسلي المفضل', Icon: Tv },
  { id: 'custom', label: 'ترفيه مخصص', defaultTitle: 'وقت ترفيه حر', Icon: Sparkles },
];

function nextFlagLevel(current: PriorityLevel): PriorityLevel {
  const idx = FLAG_ORDER.indexOf(current);
  return FLAG_ORDER[(idx + 1) % FLAG_ORDER.length];
}

export function TasksApp() {
  const {
    tasks,
    addTask,
    updateTask,
    toggleTaskComplete,
    softDeleteTask,
    paraItems,
    focusedItemId,
    clearFocusedItem,
    navigateToApp,
    settings,
    updateSettings,
    pushToast,
  } = useLifeOS();

  const [filter, setFilter] = useState<FilterId>('today');
  const [paraFilterId, setParaFilterId] = useState<string | null>(null);
  const [flagFilter, setFlagFilter] = useState<PriorityLevel | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickFlag, setQuickFlag] = useState<PriorityLevel>('medium');
  const [quickDuration, setQuickDuration] = useState<number>(60);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>('task-1');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Gamification Reward Timer & Config panel state
  const [editingReward, setEditingReward] = useState(false);
  const [rewardRunning, setRewardRunning] = useState(false);
  const [rewardSecondsLeft, setRewardSecondsLeft] = useState<number | null>(null);

  const gamificationConfig = settings.taskGamification;

  const projects = useMemo(() => paraItems.filter((p) => p.kind === 'project'), [paraItems]);
  const areas = useMemo(() => paraItems.filter((p) => p.kind === 'area'), [paraItems]);

  useEffect(() => {
    if (focusedItemId && tasks.some((t) => t.id === focusedItemId && !t.deletedAt)) {
      setSelectedTaskId(focusedItemId);
      setFilter('all');
      setFlagFilter('all');
      setMobileDetailOpen(true);
      clearFocusedItem();
    }
  }, [focusedItemId, tasks, clearFocusedItem]);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.deletedAt), [tasks]);

  const gamification = useMemo(
    () => calculateDailyGamificationReward(activeTasks, gamificationConfig.maxRewardMinutes, TODAY_ISO),
    [activeTasks, gamificationConfig.maxRewardMinutes]
  );

  // Keep reward countdown synced cleanly when earnedMinutes changes while not running
  useEffect(() => {
    if (!rewardRunning) {
      setRewardSecondsLeft(gamification.earnedMinutes * 60);
    }
  }, [gamification.earnedMinutes, rewardRunning]);

  useEffect(() => {
    if (!rewardRunning) return;
    const timer = window.setInterval(() => {
      setRewardSecondsLeft((prev) => {
        const current = prev ?? gamification.earnedMinutes * 60;
        if (current <= 1) {
          setRewardRunning(false);
          pushToast({
            message: 'انتهى وقت الترفيه المستحق لهذا اليوم — أحسنت الالتزام!',
            tone: 'info',
          });
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rewardRunning, gamification.earnedMinutes, pushToast]);

  const filteredTasks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeTasks.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !t.tags.some((tg) => tg.toLowerCase().includes(q))) {
        return false;
      }
      if (flagFilter !== 'all' && t.priority !== flagFilter) {
        return false;
      }
      if (paraFilterId) {
        if (t.projectId !== paraFilterId && t.areaId !== paraFilterId) return false;
        return true;
      }
      if (filter === 'today') return t.dueDate === TODAY_ISO;
      if (filter === 'upcoming') return Boolean(t.dueDate && t.dueDate > TODAY_ISO && t.status !== 'done');
      if (filter === 'inbox') return !t.projectId && !t.areaId && t.status !== 'done';
      if (filter === 'overdue') return Boolean(t.dueDate && t.dueDate < TODAY_ISO && t.status !== 'done');
      if (filter === 'completed') return t.status === 'done';
      return true;
    });
  }, [activeTasks, filter, paraFilterId, flagFilter, searchTerm]);

  const selectedTask = activeTasks.find((t) => t.id === selectedTaskId) ?? null;

  const stats = useMemo(() => {
    const total = activeTasks.length;
    const done = activeTasks.filter((t) => t.status === 'done').length;
    const overdue = activeTasks.filter((t) => t.dueDate && t.dueDate < TODAY_ISO && t.status !== 'done').length;
    return { total, done, overdue, rate: total ? Math.round((done / total) * 100) : 0 };
  }, [activeTasks]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateTaskTitle(quickTitle);
    if (err) {
      setQuickError(err);
      return;
    }
    const proj = projects.find((p) => p.id === paraFilterId);
    const area = areas.find((a) => a.id === paraFilterId);
    const created = addTask({
      title: quickTitle,
      priority: quickFlag,
      durationMinutes: quickDuration,
      dueDate: filter === 'today' ? TODAY_ISO : undefined,
      projectId: proj?.id,
      areaId: area?.id ?? proj?.areaId,
    });
    setQuickTitle('');
    setQuickError(null);
    setSelectedTaskId(created.id);
  };

  const toggleGamification = () => {
    const nextEnabled = !gamificationConfig.enabled;
    updateSettings({
      taskGamification: { ...gamificationConfig, enabled: nextEnabled },
    });
    if (!nextEnabled) {
      setRewardRunning(false);
    }
    pushToast({
      message: nextEnabled
        ? 'تم تفعيل نظام مكافأة الترفيه اليومية (Gamification)'
        : 'تم إيقاف نظام مكافأة الترفيه — يمكنك إعادة تفعيله في أي وقت',
      tone: 'info',
    });
  };

  const updateRewardConfig = (patch: Partial<typeof gamificationConfig>) => {
    updateSettings({
      taskGamification: { ...gamificationConfig, ...patch },
    });
  };

  const openTaskDetails = (id: string) => {
    setSelectedTaskId(id);
    setMobileDetailOpen(true);
  };

  const activeRewardKind =
    REWARD_KINDS.find((k) => k.id === gamificationConfig.rewardKind) ?? REWARD_KINDS[0];
  const RewardIcon = activeRewardKind.Icon;

  const displaySeconds = rewardSecondsLeft ?? gamification.earnedMinutes * 60;
  const rewardTimerFormatted = `${String(Math.floor(displaySeconds / 60)).padStart(2, '0')}:${String(
    displaySeconds % 60
  ).padStart(2, '0')}`;

  const showRewardCard =
    gamificationConfig.enabled && (filter === 'today' || filter === 'all') && !paraFilterId;

  return (
    <div className="space-y-5">
      {/* Top App Header + Inline Statistics + Optional Gamification Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">المهام</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            <span>نسبة الإنجاز: {stats.rate}%</span>
            <span>·</span>
            <span>مكتملة: {stats.done}</span>
            <span>·</span>
            <span className={stats.overdue > 0 ? 'text-rose-500 font-semibold' : ''}>
              متأخرة: {stats.overdue}
            </span>
            {gamificationConfig.enabled && (
              <>
                <span>·</span>
                <span className="text-violet-600 dark:text-violet-400 font-semibold">
                  مكافأة اليوم: {formatArabicDuration(gamification.earnedMinutes)} /{' '}
                  {formatArabicDuration(gamification.maxRewardMinutes)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Gamification Optional Toggle + View Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            role="switch"
            aria-checked={gamificationConfig.enabled}
            onClick={toggleGamification}
            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
              gamificationConfig.enabled
                ? 'border-violet-500/50 bg-violet-500/12 text-violet-700 dark:text-violet-300'
                : 'border-slate-200 dark:border-slate-800 bg-surface text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>نظام المكافأة</span>
            <span
              className={`w-7 h-4 rounded-full relative transition-colors ${
                gamificationConfig.enabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                  gamificationConfig.enabled ? 'left-0.5' : 'right-0.5'
                }`}
              />
            </span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 shrink-0">
            {([
              ['list', 'قائمة وتفاصيل', List],
              ['kanban', 'لوحة Kanban', Kanban],
              ['timeline', 'خط زمني', GanttChart],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  viewMode === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 3-Zone App Layout: Contextual Sidebar (PARA & Filters) + Task Canvas + Detail Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Internal Sidebar (only inside Tasks app) */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-5">
          <div>
            <label htmlFor="tasks-search" className="sr-only">
              بحث في المهام
            </label>
            <input
              id="tasks-search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث في المهام أو الوسوم..."
              className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-500 px-2 pb-1">الفلاتر الذكية</div>
            {([
              ['today', 'اليوم', activeTasks.filter((t) => t.dueDate === TODAY_ISO).length],
              ['upcoming', 'القادمة', activeTasks.filter((t) => t.dueDate && t.dueDate > TODAY_ISO && t.status !== 'done').length],
              ['inbox', 'الوارد', activeTasks.filter((t) => !t.projectId && !t.areaId && t.status !== 'done').length],
              ['overdue', 'المتأخرة', stats.overdue],
              ['completed', 'المكتملة', stats.done],
              ['all', 'الكل', activeTasks.length],
            ] as const).map(([id, label, count]) => {
              const active = !paraFilterId && filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setParaFilterId(null);
                    setFilter(id);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong/70'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono-num text-[11px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Importance Flag Filter */}
          <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold text-slate-500">فلاج الأهمية</span>
              {flagFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFlagFilter('all')}
                  className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                >
                  عرض الكل
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {FLAG_ORDER.filter((f) => f !== 'none').map((flagId) => {
                const meta = FLAG_META[flagId];
                const count = activeTasks.filter((t) => t.priority === flagId).length;
                const active = flagFilter === flagId;
                return (
                  <button
                    key={flagId}
                    type="button"
                    onClick={() => setFlagFilter(active ? 'all' : flagId)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between gap-1 border transition-colors ${
                      active
                        ? `${meta.badgeBg} ${meta.borderColor}`
                        : 'border-slate-200/70 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong/70'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Flag className={`w-3 h-3 shrink-0 ${meta.color}`} fill="currentColor" />
                      <span>{meta.label}</span>
                    </span>
                    <span className="font-mono-num opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PARA-Native Projects & Areas Organization (no parallel custom lists) */}
          <div className="space-y-1.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 px-2">Projects</div>
            {projects.map((proj) => {
              const prog = calculateProjectProgress(proj.id, tasks);
              const active = paraFilterId === proj.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setParaFilterId(active ? null : proj.id)}
                  className={`w-full px-3 py-2 rounded-xl text-xs text-right space-y-1 transition-colors ${
                    active
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{proj.title}</span>
                    <span className="font-mono-num text-[11px] shrink-0">{prog.percent}%</span>
                  </div>
                  <div className="h-1 rounded-full bg-strong overflow-hidden">
                    <div className="h-full bg-sky-500" style={{ width: `${prog.percent}%` }} />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 px-2">Areas</div>
            {areas.map((area) => {
              const active = paraFilterId === area.id;
              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => setParaFilterId(active ? null : area.id)}
                  className={`w-full px-3 py-1.5 rounded-xl text-xs text-right flex items-center justify-between transition-colors ${
                    active
                      ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-muted dark:hover:bg-strong/70'
                  }`}
                >
                  <span className="truncate">{area.title}</span>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: area.color }} />
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center List / Kanban / Timeline */}
        <section
          className={`${
            viewMode === 'list' ? 'lg:col-span-5' : 'lg:col-span-9'
          } rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 sm:p-5 space-y-4`}
        >
          {/* Instant Enter Quick-Add Input + Flag & Duration Controls */}
          <form onSubmit={handleQuickSubmit} className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                value={quickTitle}
                onChange={(e) => {
                  setQuickTitle(e.target.value);
                  setQuickError(null);
                }}
                placeholder="اكتب عنوان المهمة واضغط Enter لتسجيلها فورًا..."
                aria-label="إضافة مهمة جديدة بسرعة"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة</span>
              </button>
            </div>

            {/* Inline Flag & Estimated Duration Bar for Quick-Add */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="اختر فلاج أهمية المهمة">
                <span className="text-slate-500 ml-1">الفلاج:</span>
                {FLAG_ORDER.map((flagId) => {
                  const meta = FLAG_META[flagId];
                  const active = quickFlag === flagId;
                  return (
                    <button
                      key={flagId}
                      type="button"
                      onClick={() => setQuickFlag(flagId)}
                      title={`${meta.label} (وزن ×${meta.weight})`}
                      className={`px-2 py-1 rounded-lg border flex items-center gap-1 transition-colors ${
                        active
                          ? `${meta.badgeBg} ${meta.borderColor} font-bold`
                          : 'border-slate-200/80 dark:border-slate-800 text-slate-500 hover:bg-muted dark:hover:bg-strong/70'
                      }`}
                    >
                      <Flag
                        className={`w-3 h-3 ${meta.color}`}
                        fill={meta.filled ? 'currentColor' : 'none'}
                      />
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-1.5 text-slate-500">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>المدة:</span>
                <select
                  aria-label="المدة المقدرة للمهمة الجديدة"
                  value={quickDuration}
                  onChange={(e) => setQuickDuration(Number(e.target.value))}
                  className="h-7 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-mono-num text-[11px] outline-none"
                >
                  {DURATION_PRESETS.map((p) => (
                    <option key={p.minutes} value={p.minutes}>
                      {p.label} ({p.minutes} د)
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {quickError && <p className="text-xs text-rose-500">{quickError}</p>}
          </form>

          {/* VIEW 1: LIST */}
          {viewMode === 'list' && (
            <div className="space-y-2">
              {filteredTasks.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    لا توجد مهام مطابقة لهذا العرض
                  </p>
                  <p className="text-xs text-slate-500">
                    أضف مهمة من الحقل أعلاه أو اختر فلتر «الكل» لعرض جميع المهام.
                  </p>
                </div>
              ) : (
                filteredTasks.map((task) => {
                  const isDone = task.status === 'done';
                  const isSelected = selectedTaskId === task.id;
                  const proj = projects.find((p) => p.id === task.projectId);
                  const flagMeta = FLAG_META[task.priority] ?? FLAG_META.medium;
                  const durationMins = getTaskDurationMinutes(task);
                  const rewardEntry = gamification.breakdownByTaskId[task.id];

                  return (
                    <div
                      key={task.id}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-2.5 transition-colors ${
                        isSelected
                          ? 'border-sky-500 bg-sky-500/8'
                          : 'border-slate-200/80 dark:border-slate-800 bg-subtle/50 dark:bg-subtle hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleTaskComplete(task.id)}
                          aria-label={isDone ? `إعادة فتح ${task.title}` : `إكمال ${task.title}`}
                          className="mt-0.5 shrink-0 transition-transform active:scale-90"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-400 hover:text-sky-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openTaskDetails(task.id)}
                          className="text-right min-w-0 flex-1 space-y-1"
                        >
                          <div
                            className={`text-sm font-medium leading-snug ${
                              isDone ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            {task.dueDate && (
                              <span
                                className={`font-mono-num ${
                                  task.dueDate < TODAY_ISO && !isDone ? 'text-rose-500 font-semibold' : ''
                                }`}
                              >
                                {task.dueDate === TODAY_ISO ? 'اليوم' : task.dueDate}
                                {task.startTime ? ` · ${task.startTime}` : ''}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                              <Clock className="w-3 h-3" />
                              <span>{formatArabicDuration(durationMins)}</span>
                            </span>
                            {gamificationConfig.enabled && rewardEntry && rewardEntry.rewardMinutesWorth > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-mono-num text-[11px] font-semibold ${
                                  isDone
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-violet-500/12 text-violet-600 dark:text-violet-300'
                                }`}
                              >
                                <Gamepad2 className="w-3 h-3" />
                                <span>
                                  {isDone ? '✓ ' : '+'}
                                  {rewardEntry.rewardMinutesWorth} د ترفيه
                                </span>
                              </span>
                            )}
                            {proj && (
                              <>
                                <span>·</span>
                                <span className="text-sky-600 dark:text-sky-400 truncate">{proj.title}</span>
                              </>
                            )}
                            {task.subtasks.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-mono-num">
                                  فرعية {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                      </div>

                      {/* Clickable Importance Flag Badge */}
                      <button
                        type="button"
                        onClick={() => updateTask(task.id, { priority: nextFlagLevel(task.priority) })}
                        title={`تغيير فلاج الأهمية (الحالي: ${flagMeta.label} · وزن ×${flagMeta.weight})`}
                        aria-label={`فلاج أهمية ${task.title}: ${flagMeta.label}`}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-transform active:scale-95 ${flagMeta.badgeBg} ${flagMeta.borderColor}`}
                      >
                        <Flag
                          className={`w-3 h-3 ${flagMeta.color}`}
                          fill={flagMeta.filled ? 'currentColor' : 'none'}
                        />
                        <span>{flagMeta.shortLabel}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW 2: KANBAN BOARD */}
          {viewMode === 'kanban' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {([
                ['todo', 'للتنفيذ'],
                ['in_progress', 'قيد التنفيذ'],
                ['done', 'مكتملة'],
              ] as [TaskStatus, string][]).map(([statusKey, colTitle]) => {
                const colTasks = filteredTasks.filter((t) => t.status === statusKey);
                return (
                  <div
                    key={statusKey}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-subtle/70 dark:bg-subtle p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold px-1">
                      <span>{colTitle}</span>
                      <span className="font-mono-num text-slate-500">{colTasks.length}</span>
                    </div>
                    <div className="space-y-2">
                      {colTasks.map((t) => {
                        const fm = FLAG_META[t.priority] ?? FLAG_META.medium;
                        return (
                          <div
                            key={t.id}
                            className="p-3 rounded-xl bg-surface border border-slate-200 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => openTaskDetails(t.id)}
                                className="text-sm font-medium text-right text-slate-900 dark:text-white hover:text-sky-500 flex-1"
                              >
                                {t.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => updateTask(t.id, { priority: nextFlagLevel(t.priority) })}
                                title={`فلاج: ${fm.label}`}
                                className="shrink-0 mt-0.5"
                              >
                                <Flag
                                  className={`w-3.5 h-3.5 ${fm.color}`}
                                  fill={fm.filled ? 'currentColor' : 'none'}
                                />
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span className="font-mono-num">
                                {formatArabicDuration(getTaskDurationMinutes(t))}
                              </span>
                              <select
                                aria-label={`تغيير حالة ${t.title}`}
                                value={t.status}
                                onChange={(e) => updateTask(t.id, { status: e.target.value as TaskStatus })}
                                className="bg-muted dark:bg-strong rounded px-1.5 py-0.5 text-[11px]"
                              >
                                <option value="todo">للتنفيذ</option>
                                <option value="in_progress">قيد التنفيذ</option>
                                <option value="done">مكتملة</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 3: TIMELINE */}
          {viewMode === 'timeline' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                الجدول الزمني للمهام حسب مواعيد الاستحقاق والمدة المحددة
              </p>
              <div className="space-y-2">
                {filteredTasks
                  .slice()
                  .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
                  .map((t) => {
                    const fm = FLAG_META[t.priority] ?? FLAG_META.medium;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTaskDetails(t.id)}
                        className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-sky-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-right"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Flag
                            className={`w-3.5 h-3.5 shrink-0 ${fm.color}`}
                            fill={fm.filled ? 'currentColor' : 'none'}
                          />
                          <span className="text-xs font-mono-num font-semibold text-sky-600 dark:text-sky-400 w-24 shrink-0">
                            {t.dueDate ?? 'غير مجدولة'}
                          </span>
                          <span className="text-sm font-medium truncate">{t.title}</span>
                        </div>
                        <span className="text-xs font-mono-num text-slate-500 shrink-0">
                          {t.startTime ? `${t.startTime} — ${t.endTime ?? ''}` : formatArabicDuration(getTaskDurationMinutes(t))}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* OPTIONAL GAMIFICATION FINALE CARD: End-of-Day Self-Entertainment Reward */}
          {showRewardCard && (
            <div
              data-testid="gamification-reward-card"
              className={`mt-4 rounded-2xl border p-4 space-y-3.5 transition-colors ${
                gamification.weightedPercent === 100 && gamification.totalTasks > 0
                  ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-500/12 via-teal-500/8 to-sky-500/10'
                  : 'border-violet-500/40 bg-gradient-to-br from-violet-500/10 via-fuchsia-500/5 to-sky-500/10'
              }`}
            >
              {/* Reward Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm ${
                      gamification.weightedPercent === 100 && gamification.totalTasks > 0
                        ? 'bg-emerald-600'
                        : 'bg-violet-600'
                    }`}
                  >
                    <RewardIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-violet-600 dark:text-violet-300">
                        المهمة الختامية · مكافأة الترفيه عن النفس
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-surface/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 font-semibold">
                        {activeRewardKind.label}
                      </span>
                    </div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                      {gamificationConfig.rewardTitle}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingReward((v) => !v)}
                  className="h-8 px-2.5 rounded-lg border border-slate-300/70 dark:border-slate-700 bg-surface/80 dark:bg-subtle text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 hover:border-violet-500"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{editingReward ? 'إغلاق' : 'تعديل المكافأة'}</span>
                </button>
              </div>

              {/* Earned Duration Readout + Weighted Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs text-slate-600 dark:text-slate-300">المدة المستحقة الآن:</span>
                    <strong
                      data-testid="gamification-earned-duration"
                      className="text-lg sm:text-xl font-extrabold font-mono-num text-violet-700 dark:text-violet-300"
                    >
                      {formatArabicDuration(gamification.earnedMinutes)}
                    </strong>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      من أصل {formatArabicDuration(gamification.maxRewardMinutes)}
                    </span>
                  </div>
                  <span
                    data-testid="gamification-weighted-percent"
                    className="text-xs font-bold font-mono-num px-2 py-0.5 rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300"
                  >
                    {gamification.weightedPercent}% مرجّح
                  </span>
                </div>

                <div className="h-2.5 rounded-full bg-surface/80 dark:bg-slate-900/70 overflow-hidden border border-violet-500/15">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      gamification.weightedPercent === 100 && gamification.totalTasks > 0
                        ? 'bg-emerald-500'
                        : 'bg-gradient-to-l from-violet-600 via-fuchsia-500 to-sky-500'
                    }`}
                    style={{ width: `${gamification.weightedPercent}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>
                    أنجزت{' '}
                    <strong className="font-mono-num text-slate-800 dark:text-slate-200">
                      {gamification.completedTasks}/{gamification.totalTasks}
                    </strong>{' '}
                    مهام اليوم · يُحسب الوقت حسب <strong>مدة المهمة × أهمية الفلاج</strong>
                  </span>
                  {gamification.remainingMinutes > 0 && gamification.totalTasks > 0 ? (
                    <span className="font-mono-num">
                      متبقي {formatArabicDuration(gamification.remainingMinutes)} لفتح المكافأة كاملة
                    </span>
                  ) : gamification.totalTasks > 0 ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      فتحت كامل وقت الترفيه! استمتع بوقتك
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Interactive Reward Session Timer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-violet-500/20">
                <div className="flex items-center gap-2.5">
                  <span className="text-lg font-bold font-mono-num text-slate-900 dark:text-white" dir="ltr">
                    {rewardTimerFormatted}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {gamification.earnedMinutes === 0
                      ? 'أكمل مهمة واحدة على الأقل لفتح وقت الترفيه'
                      : rewardRunning
                        ? 'جلسة الترفيه قيد التشغيل...'
                        : 'جاهز لبدء جلسة الترفيه'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={gamification.earnedMinutes === 0}
                    onClick={() => setRewardRunning((r) => !r)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      gamification.earnedMinutes === 0
                        ? 'bg-strong text-slate-400 cursor-not-allowed'
                        : rewardRunning
                          ? 'bg-amber-500 hover:bg-amber-400 text-white'
                          : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {rewardRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{rewardRunning ? 'إيقاف مؤقت' : 'ابدأ الترفيه'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={gamification.earnedMinutes === 0}
                    onClick={() => {
                      setRewardRunning(false);
                      setRewardSecondsLeft(gamification.earnedMinutes * 60);
                    }}
                    aria-label="إعادة ضبط مؤقت الترفيه"
                    className="h-8 w-8 rounded-lg border border-slate-300/70 dark:border-slate-700 bg-surface/70 dark:bg-subtle flex items-center justify-center hover:bg-muted dark:hover:bg-strong disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Inline Reward Customizer Panel */}
              {editingReward && (
                <div className="pt-3 border-t border-violet-500/20 space-y-3 text-xs">
                  <div className="space-y-1.5">
                    <span className="text-slate-600 dark:text-slate-300 font-semibold block">
                      نوع نشاط الترفيه
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {REWARD_KINDS.map((kind) => {
                        const KIcon = kind.Icon;
                        const active = gamificationConfig.rewardKind === kind.id;
                        return (
                          <button
                            key={kind.id}
                            type="button"
                            onClick={() =>
                              updateRewardConfig({
                                rewardKind: kind.id,
                                rewardTitle: kind.defaultTitle,
                              })
                            }
                            className={`px-2.5 py-2 rounded-xl border flex items-center justify-center gap-1.5 font-semibold transition-colors ${
                              active
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-surface/80 dark:bg-subtle border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <KIcon className="w-3.5 h-3.5" />
                            <span>{kind.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-slate-600 dark:text-slate-300 font-semibold">اسم مهمة الترفيه</span>
                      <input
                        value={gamificationConfig.rewardTitle}
                        onChange={(e) => updateRewardConfig({ rewardTitle: e.target.value })}
                        placeholder="مثال: لعب FIFA أو مشاهدة فيلم"
                        className="w-full h-9 px-3 rounded-xl bg-surface dark:bg-inset border border-slate-200 dark:border-slate-700 outline-none focus:border-violet-500"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-slate-600 dark:text-slate-300 font-semibold">
                        الحد الأقصى للترفيه (بالدقائق عند إنجاز 100%)
                      </span>
                      <input
                        type="number"
                        min={15}
                        max={360}
                        step={15}
                        value={gamificationConfig.maxRewardMinutes}
                        onChange={(e) => {
                          const val = Math.max(15, Math.min(360, Number(e.target.value) || 60));
                          updateRewardConfig({ maxRewardMinutes: val });
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-surface dark:bg-inset border border-slate-200 dark:border-slate-700 font-mono-num outline-none focus:border-violet-500"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-500 ml-1">مدد سريعة:</span>
                    {REWARD_DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset.minutes}
                        type="button"
                        onClick={() => updateRewardConfig({ maxRewardMinutes: preset.minutes })}
                        className={`px-2.5 py-1 rounded-lg border font-mono-num font-semibold ${
                          gamificationConfig.maxRewardMinutes === preset.minutes
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-surface/80 dark:bg-subtle border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Desktop Side Detail Pane (in List view) */}
        {viewMode === 'list' && (
          <aside className="hidden lg:block lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 sticky top-20">
            {selectedTask ? (
              <TaskDetailEditor
                task={selectedTask}
                projects={projects}
                areas={areas}
                tasks={tasks}
                gamificationEnabled={gamificationConfig.enabled}
                rewardWorthMinutes={gamification.breakdownByTaskId[selectedTask.id]?.rewardMinutesWorth}
                onUpdate={(patch) => updateTask(selectedTask.id, patch)}
                onToggleDone={() => toggleTaskComplete(selectedTask.id)}
                onDelete={() => {
                  softDeleteTask(selectedTask.id);
                  setSelectedTaskId(null);
                }}
                onOpenProject={(pid) => navigateToApp('para', { focusItemId: pid })}
              />
            ) : (
              <div className="py-16 text-center text-sm text-slate-500">
                اختر مهمة من القائمة لعرض وتعديل تفاصيلها الكاملة.
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Mobile / Kanban Detail Bottom Sheet */}
      {mobileDetailOpen && selectedTask && (
        <div
          className={`${viewMode === 'list' ? 'lg:hidden' : ''} fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4`}
          onClick={() => setMobileDetailOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`تفاصيل المهمة ${selectedTask.title}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[86vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500">تفاصيل المهمة</span>
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                aria-label="إغلاق تفاصيل المهمة"
                className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <TaskDetailEditor
              task={selectedTask}
              projects={projects}
              areas={areas}
              tasks={tasks}
              gamificationEnabled={gamificationConfig.enabled}
              rewardWorthMinutes={gamification.breakdownByTaskId[selectedTask.id]?.rewardMinutesWorth}
              onUpdate={(patch) => updateTask(selectedTask.id, patch)}
              onToggleDone={() => toggleTaskComplete(selectedTask.id)}
              onDelete={() => {
                softDeleteTask(selectedTask.id);
                setMobileDetailOpen(false);
                setSelectedTaskId(null);
              }}
              onOpenProject={(pid) => {
                setMobileDetailOpen(false);
                navigateToApp('para', { focusItemId: pid });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function TaskDetailEditor({
  task,
  projects,
  areas,
  tasks,
  gamificationEnabled,
  rewardWorthMinutes,
  onUpdate,
  onToggleDone,
  onDelete,
  onOpenProject,
}: {
  task: TaskItem;
  projects: ReturnType<typeof useLifeOS>['paraItems'];
  areas: ReturnType<typeof useLifeOS>['paraItems'];
  tasks: TaskItem[];
  gamificationEnabled: boolean;
  rewardWorthMinutes?: number;
  onUpdate: (patch: Partial<TaskItem>) => void;
  onToggleDone: () => void;
  onDelete: () => void;
  onOpenProject: (projectId: string) => void;
}) {
  const [mdTab, setMdTab] = useState<'edit' | 'preview'>('preview');
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');

  const linkedProject = projects.find((p) => p.id === task.projectId);
  const projectProg = linkedProject ? calculateProjectProgress(linkedProject.id, tasks) : null;
  const currentDuration = getTaskDurationMinutes(task);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 flex-1">
          <button
            type="button"
            onClick={onToggleDone}
            aria-label={task.status === 'done' ? 'إعادة فتح المهمة' : 'إكمال المهمة'}
            className="mt-1 shrink-0"
          >
            {task.status === 'done' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : (
              <Circle className="w-5 h-5 text-slate-400 hover:text-sky-500" />
            )}
          </button>
          <textarea
            rows={2}
            value={task.title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            aria-label="عنوان المهمة"
            className="w-full bg-transparent text-base font-bold leading-snug text-slate-900 dark:text-white outline-none focus:underline resize-none"
          />
        </div>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`نقل ${task.title} إلى السلة`}
          className="w-8 h-8 rounded-lg hover:bg-rose-500/10 text-slate-400 hover:text-rose-500 flex items-center justify-center shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Importance Flag Selector + Duration (Feeds Weighted Gamification Score) */}
      <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 space-y-3 text-xs">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-red-500" />
              <span>فلاج أهمية المهمة</span>
            </span>
            {gamificationEnabled && typeof rewardWorthMinutes === 'number' && (
              <span className="text-[11px] font-mono-num font-semibold text-violet-600 dark:text-violet-300">
                تفتح +{rewardWorthMinutes} د ترفيه
              </span>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1">
            {FLAG_ORDER.map((flagId) => {
              const meta = FLAG_META[flagId];
              const active = task.priority === flagId;
              return (
                <button
                  key={flagId}
                  type="button"
                  onClick={() => onUpdate({ priority: flagId })}
                  className={`py-1.5 px-1 rounded-lg border flex flex-col items-center gap-0.5 transition-colors ${
                    active
                      ? `${meta.badgeBg} ${meta.borderColor} font-bold`
                      : 'bg-surface border-slate-200 dark:border-slate-800 text-slate-500 hover:border-slate-300'
                  }`}
                >
                  <Flag
                    className={`w-3.5 h-3.5 ${meta.color}`}
                    fill={meta.filled ? 'currentColor' : 'none'}
                  />
                  <span className="text-[10px] leading-tight">{meta.shortLabel}</span>
                  <span className="text-[9px] font-mono-num opacity-75">×{meta.weight}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-500" />
              <span>مدة المهمة المقدّرة</span>
            </span>
            <span className="font-mono-num font-bold text-slate-800 dark:text-slate-200">
              {formatArabicDuration(currentDuration)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {DURATION_PRESETS.map((preset) => {
              const active = currentDuration === preset.minutes;
              return (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => onUpdate({ durationMinutes: preset.minutes })}
                  className={`px-2 py-1 rounded-lg border font-mono-num text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-surface border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            <input
              type="number"
              min={5}
              max={480}
              step={5}
              aria-label="مدة المهمة بالدقائق"
              value={currentDuration}
              onChange={(e) => {
                const val = Math.max(5, Math.min(480, Number(e.target.value) || 15));
                onUpdate({ durationMinutes: val });
              }}
              className="w-16 h-7 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700 font-mono-num text-[11px] outline-none"
            />
          </div>
        </div>
      </div>

      {/* PARA Project & Area Link (Shows Live Project Progress Impact) */}
      <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500 flex items-center gap-1">
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Project (PARA)</span>
            </span>
            <select
              value={task.projectId ?? ''}
              onChange={(e) => {
                const pid = e.target.value || undefined;
                const proj = projects.find((p) => p.id === pid);
                onUpdate({ projectId: pid, areaId: proj?.areaId ?? task.areaId });
              }}
              className="w-full h-9 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700"
            >
              <option value="">غير مرتبط بمشروع</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Area (PARA)</span>
            <select
              value={task.areaId ?? ''}
              onChange={(e) => onUpdate({ areaId: e.target.value || undefined })}
              className="w-full h-9 px-2 rounded-lg bg-surface border border-slate-200 dark:border-slate-700"
            >
              <option value="">غير مصنّفة</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {linkedProject && projectProg && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              تقدّم المشروع المحسوب:{' '}
              <strong className="font-mono-num text-sky-600 dark:text-sky-400">
                {projectProg.percent}% ({projectProg.completed}/{projectProg.total})
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onOpenProject(linkedProject.id)}
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
            >
              فتح المشروع ←
            </button>
          </div>
        )}
      </div>

      {/* Dates, Times, Recurrence */}
      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <label className="space-y-1">
          <span className="text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>تاريخ الاستحقاق</span>
          </span>
          <input
            type="date"
            value={task.dueDate ?? ''}
            onChange={(e) => onUpdate({ dueDate: e.target.value || undefined })}
            className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
          />
        </label>

        <label className="space-y-1">
          <span className="text-slate-500 flex items-center gap-1">
            <Repeat className="w-3.5 h-3.5" />
            <span>التكرار</span>
          </span>
          <select
            value={task.recurrence ?? 'none'}
            onChange={(e) => onUpdate({ recurrence: e.target.value as TaskItem['recurrence'] })}
            className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
          >
            <option value="none">بدون تكرار</option>
            <option value="daily">يوميًا</option>
            <option value="weekly">أسبوعيًا</option>
            <option value="monthly">شهريًا</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>وقت البداية</span>
          </span>
          <input
            type="time"
            value={task.startTime ?? ''}
            onChange={(e) => onUpdate({ startTime: e.target.value || undefined })}
            className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
          />
        </label>

        <label className="space-y-1">
          <span className="text-slate-500">وقت النهاية (اختياري)</span>
          <input
            type="time"
            value={task.endTime ?? ''}
            onChange={(e) => onUpdate({ endTime: e.target.value || undefined })}
            className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
          />
        </label>

        <label className="col-span-2 space-y-1">
          <span className="text-slate-500">التذكير</span>
          <input
            value={task.reminder ?? ''}
            onChange={(e) => onUpdate({ reminder: e.target.value })}
            placeholder="مثل: قبل الموعد بـ 15 د"
            className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
          />
        </label>
      </div>

      {/* Markdown Description */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">الوصف (Markdown)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMdTab('edit')}
              className={mdTab === 'edit' ? 'text-sky-500 font-semibold' : 'text-slate-500'}
            >
              تحرير
            </button>
            <button
              type="button"
              onClick={() => setMdTab('preview')}
              className={mdTab === 'preview' ? 'text-sky-500 font-semibold' : 'text-slate-500'}
            >
              معاينة
            </button>
          </div>
        </div>
        {mdTab === 'edit' ? (
          <textarea
            rows={4}
            value={task.description}
            onChange={(e) => onUpdate({ description: e.target.value })}
            placeholder="أضف وصفًا بصيغة Markdown..."
            className="w-full p-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
          />
        ) : (
          <div className="p-3 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 min-h-[72px]">
            {task.description ? (
              <MarkdownPreview content={task.description} />
            ) : (
              <p className="text-xs text-slate-400">لا يوجد وصف بعد — اضغط «تحرير» لإضافة تفاصيل Markdown.</p>
            )}
          </div>
        )}
      </div>

      {/* Subtasks */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          المهام الفرعية ({task.subtasks.filter((s) => s.done).length}/{task.subtasks.length})
        </div>
        <div className="space-y-1.5">
          {task.subtasks.map((st) => (
            <div key={st.id} className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={st.done}
                  onChange={() =>
                    onUpdate({
                      subtasks: task.subtasks.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)),
                    })
                  }
                  className="accent-sky-600"
                />
                <span className={st.done ? 'line-through text-slate-400' : ''}>{st.title}</span>
              </label>
              <button type="button" aria-label={`حذف المهمة الفرعية ${st.title}`} className="p-1 rounded text-rose-500 hover:bg-rose-500/10"
                onClick={() => onUpdate({ subtasks: task.subtasks.filter(item => item.id !== st.id) })}><Trash2 className="size-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newSubtask.trim()) {
                e.preventDefault();
                onUpdate({
                  subtasks: [...task.subtasks, { id: `st-${Date.now()}`, title: newSubtask.trim(), done: false }],
                });
                setNewSubtask('');
              }
            }}
            placeholder="أضف مهمة فرعية واضغط Enter..."
            className="flex-1 h-8 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none"
          />
        </div>
      </div>

      {/* Tags & Attachments */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Tag className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-600 dark:text-slate-300">
            {task.tags.length > 0 ? task.tags.join(' · ') : 'بدون وسوم'}
          </span>
          <input
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newTag.trim()) {
                e.preventDefault();
                onUpdate({ tags: [...task.tags, newTag.trim()] });
                setNewTag('');
              }
            }}
            placeholder="+ وسم"
            className="w-16 px-1.5 py-0.5 rounded bg-muted dark:bg-strong text-xs outline-none"
          />
        </div>
        {task.attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-slate-500">
            <Paperclip className="w-3.5 h-3.5" />
            {task.attachments.map((attachment, index) => <span key={index} className="flex min-w-0 gap-1 rounded-lg bg-raised px-2 py-1">
              <span className="wrap-anywhere" dir="auto">{attachment}</span>
              <button type="button" aria-label="إزالة مرفق المهمة" className="text-rose-500" onClick={() =>
                onUpdate({ attachments: task.attachments.filter((_, itemIndex) => itemIndex !== index) })}><Trash2 className="size-3.5" /></button>
            </span>)}
          </div>
        )}
      </div>
    </div>
  );
}
