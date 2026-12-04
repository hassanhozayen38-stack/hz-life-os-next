import { ThemedSelect } from '../components/Picker';
import { TimeField } from '../components/DateTimePicker';
import { TrashRecordButton } from '../components/TrashRecordButton';
import React, { useMemo, useState } from 'react';
import {
  Ban,
  BarChart3,
  Check,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { DynamicIcon, ICON_REGISTRY } from '../components/BrandMark';
import { HABIT_CATALOG, type HabitCatalogEntry } from '../data/seedData';
import { useLifeOS } from '../store/LifeOSContext';
import type { HabitItem, HabitType } from '../types/lifeos';
import {
  calculateHabitMetrics,
  isHabitCompletedOnDate,
  isHabitRelapsedOnDate,
  shiftIsoDate,
  TODAY_ISO,
} from '../utils/lifeOsLogic';

const HABIT_COLORS = [
  '#0EA5E9',
  '#0284C7',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#8B5CF6',
  '#EC4899',
  '#E11D48',
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#10B981',
  '#059669',
  '#0F766E',
];

const CATALOG_TABS: Array<'الكل' | HabitCatalogEntry['category']> = [
  'الكل',
  'العبادات',
  'عادات أمنعها',
  'الصحة واللياقة',
  'التعلّم والمعرفة',
  'الإنتاجية والهدوء',
];

function catalogSearchKey(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u064b-\u065f\u0670]/g, '').replace(/ـ/g, '');
}

export function HabitsApp() {
  const { habits, addHabit, updateHabit, toggleHabitDate, paraItems } = useLifeOS();
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogCat, setCatalogCat] = useState<'الكل' | HabitCatalogEntry['category']>('الكل');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [habitModal, setHabitModal] = useState<{ mode: 'create'; template?: HabitCatalogEntry } | { mode: 'edit'; habit: HabitItem } | null>(null);
  const [selectedHabitId, setSelectedHabitId] = useState<string>('hab-read');
  const [editingCell, setEditingCell] = useState<{ habitId: string; dateIso: string; value: string } | null>(null);

  const activeHabits = useMemo(() => habits.filter((h) => !h.deletedAt), [habits]);

  // 7-day window including 5 past days, Today, and 1 clearly distinguished upcoming future day
  const weekStrip = useMemo(
    () => [-5, -4, -3, -2, -1, 0, 1].map((offset) => ({ offset, dateIso: shiftIsoDate(TODAY_ISO, offset) })),
    []
  );

  // 21-day historical calendar for selected habit
  const historyDays = useMemo(
    () => Array.from({ length: 21 }, (_, idx) => shiftIsoDate(TODAY_ISO, idx - 18)),
    []
  );

  const selectedHabit = activeHabits.find((h) => h.id === selectedHabitId) ?? activeHabits[0];

  const overallMetrics = useMemo(() => {
    if (activeHabits.length === 0) return { todayDone: 0, avgAdherence: 0, bestStreak: 0 };
    const todayDone = activeHabits.filter((h) => isHabitCompletedOnDate(h, TODAY_ISO)).length;
    const ms = activeHabits.map((h) => calculateHabitMetrics(h, TODAY_ISO));
    const avgAdherence = Math.round(ms.reduce((s, m) => s + m.adherence14d, 0) / ms.length);
    const bestStreak = Math.max(...ms.map((m) => m.streak));
    return { todayDone, avgAdherence, bestStreak };
  }, [activeHabits]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearchKey(catalogSearch.trim());
    return HABIT_CATALOG.filter((item) => {
      if (catalogCat !== 'الكل' && item.category !== catalogCat) return false;
      if (q && !catalogSearchKey([item.title, item.category, item.desc].join(' ')).includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalogCat, catalogSearch]);

  return (
    <div className="space-y-6">
      {/* Top Header + Summary KPIs + Custom Habit & Catalog Triggers */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">العادات</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            <span>اليوم: {overallMetrics.todayDone}/{activeHabits.length}</span>
            <span>·</span>
            <span>متوسط الالتزام (14 يومًا): {overallMetrics.avgAdherence}%</span>
            <span>·</span>
            <span>أطول سلسلة نشطة: {overallMetrics.bestStreak} أيام</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHabitModal({ mode: 'create' })}
            className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء عادة خاصة / عادة منع</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCatalog((v) => !v)}
            className={`h-10 px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              showCatalog
                ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-800 bg-surface text-slate-700 dark:text-slate-200 hover:border-sky-500/50'
            }`}
          >
            <Sparkles className="w-4 h-4 text-sky-500" />
            <span>كتالوج العادات ({HABIT_CATALOG.length})</span>
          </button>
        </div>
      </div>

      {/* Expanded Categorized & Searchable Habit Catalog */}
      {showCatalog && (
        <section className="p-4 sm:p-5 rounded-2xl border border-sky-500/30 bg-surface space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-sky-500" />
                <span>كتالوج العادات الجاهزة ({filteredCatalog.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                يشمل عادات إيجابية، عادات كمّية، وعادات «أمنعها» تُحسب مكتملة تلقائيًا كل يوم
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCatalog(false)}
              aria-label="إغلاق الكتالوج"
              className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center self-end sm:self-auto"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATALOG_TABS.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatalogCat(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    catalogCat === cat
                      ? cat === 'عادات أمنعها'
                        ? 'bg-rose-600 text-white'
                        : 'bg-sky-600 text-white'
                      : 'bg-muted text-slate-600 dark:text-slate-300 hover:bg-strong dark:hover:bg-strong'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="ابحث في الكتالوج..."
                className="w-full h-9 pr-9 pl-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto pl-1">
            {filteredCatalog.map((item) => (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  if (item.category === 'العبادات') {
                    setHabitModal({ mode: 'create', template: item });
                    return;
                  }
                  addHabit({
                    title: item.title,
                    iconName: item.iconName,
                    color: item.color,
                    type: item.type,
                    target: item.target,
                    unit: item.unit,
                    schedule: item.schedule,
                  });
                  setShowCatalog(false);
                }}
                className="p-3.5 rounded-xl text-white text-right flex items-center justify-between gap-3 transition-transform active:scale-[0.98]"
                style={{ background: `linear-gradient(135deg, ${item.color} 0%, ${item.color}cc 100%)` }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                    <DynamicIcon name={item.iconName} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{item.title}</div>
                    <div className="text-[11px] opacity-90 truncate">
                      {item.type === 'avoid'
                        ? 'عادة منع · تلقائي يوميًا'
                        : item.type === 'quantity'
                          ? `هدف: ${item.target} ${item.unit}`
                          : item.schedule}
                    </div>
                  </div>
                </div>
                <Plus className="w-4 h-4 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Full-Color Visual Habit Cards + Weekly Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            العادات الإيجابية تُسجَّل بزر «تم»، وعادات «أمنعها» تُحسب ملتزمة تلقائيًا كل يوم ولا تعدّلها إلا عند الانتكاسة
          </span>
          <span>الأيام القادمة تظهر بخط متقطع</span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {activeHabits.map((h) => {
            const isAvoid = h.type === 'avoid';
            const doneToday = isHabitCompletedOnDate(h, TODAY_ISO);
            const relapsedToday = isHabitRelapsedOnDate(h, TODAY_ISO);
            const metrics = calculateHabitMetrics(h, TODAY_ISO);
            const todayVal = h.logs[TODAY_ISO];
            const area = paraItems.find((p) => p.id === h.areaId);
            const isSelected = selectedHabit?.id === h.id;

            return (
              <article
                key={h.id}
                className={`rounded-2xl p-4 sm:p-5 text-white transition-all ${
                  isSelected ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[#090E1A]' : ''
                }`}
                style={{
                  background: relapsedToday
                    ? 'linear-gradient(135deg, #4C0519 0%, #881337 100%)'
                    : `linear-gradient(135deg, ${h.color} 0%, ${h.color}cc 100%)`,
                }}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedHabitId(h.id)}
                    className="flex items-center gap-3 text-right min-w-0"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
                      <DynamicIcon name={h.iconName} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-base font-bold truncate">{h.title}</h2>
                      </div>
                      <div className="text-xs text-white/85 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{isAvoid ? 'عادة منع · تلقائي يوميًا' : h.schedule}</span>
                        {area && (
                          <>
                            <span>·</span>
                            <span className="truncate">{area.title}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHabitModal({ mode: 'edit', habit: h })}
                      aria-label={`تخصيص ${h.title}`}
                      title="تخصيص الاسم واللون والأيقونة"
                      className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    {h.type === 'quantity' && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCell({
                            habitId: h.id,
                            dateIso: TODAY_ISO,
                            value: String(typeof todayVal === 'number' ? todayVal : 0),
                          })
                        }
                        className="px-2.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-mono-num font-semibold"
                      >
                        {typeof todayVal === 'number' ? todayVal : 0}/{h.target} {h.unit}
                      </button>
                    )}

                    {isAvoid ? (
                      <button
                        type="button"
                        onClick={() => toggleHabitDate(h.id, TODAY_ISO)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-transform active:scale-95 ${
                          relapsedToday
                            ? 'bg-white text-rose-700 shadow-sm'
                            : 'bg-slate-950/30 hover:bg-rose-950/60 text-white border border-white/25'
                        }`}
                      >
                        {relapsedToday ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>انتكاسة · تراجع</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4 text-emerald-200" />
                            <span>ملتزم ✓ · انتكست؟</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleHabitDate(h.id, TODAY_ISO)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-transform active:scale-95 ${
                          doneToday
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'bg-slate-950/30 hover:bg-slate-950/45 text-white border border-white/25'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{doneToday ? 'تم (تراجع)' : 'تم'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Weekly Grid Strip (Past Days + Today + Upcoming Future Day) */}
                <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between gap-2">
                  <div className="grid grid-cols-7 gap-1.5 flex-1">
                    {weekStrip.map(({ offset, dateIso }) => {
                      const isFuture = offset > 0;
                      const isToday = offset === 0;
                      const done = isHabitCompletedOnDate(h, dateIso);
                      const relapsed = isHabitRelapsedOnDate(h, dateIso);
                      return (
                        <button
                          key={dateIso}
                          type="button"
                          disabled={isFuture}
                          onClick={() => {
                            if (h.type === 'quantity') {
                              const current = typeof h.logs[dateIso] === 'number' ? Number(h.logs[dateIso]) : 0;
                              toggleHabitDate(h.id, dateIso, current >= (h.target ?? 1) ? 0 : h.target ?? 1);
                            } else {
                              toggleHabitDate(h.id, dateIso);
                            }
                          }}
                          aria-label={`${h.title} يوم ${dateIso}${
                            isFuture ? ' (قادم)' : relapsed ? ' انتكاسة' : done ? ' مكتمل' : ' غير مكتمل'
                          }`}
                          className={`py-1.5 rounded-lg text-center text-[11px] font-mono-num transition-colors ${
                            isFuture
                              ? 'border border-dashed border-white/35 text-white/55 cursor-not-allowed'
                              : relapsed
                                ? 'bg-rose-950/70 border border-rose-300/70 text-rose-100 font-bold'
                                : done
                                  ? 'bg-white text-slate-900 font-bold'
                                  : isToday
                                    ? 'bg-slate-950/35 border border-white/50 text-white'
                                    : 'bg-slate-950/20 hover:bg-slate-950/35 text-white/85'
                          }`}
                        >
                          <div>{dateIso.slice(8)}</div>
                          <div className="text-[9px]">
                            {isFuture ? 'قادم' : relapsed ? '✕' : done ? '✓' : '·'}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-left shrink-0 pl-1">
                    <div className="text-sm font-bold font-mono-num flex items-center gap-1 justify-end">
                      <Flame className="w-3.5 h-3.5" />
                      <span>{metrics.streak}</span>
                    </div>
                    <div className="text-[10px] text-white/80 font-mono-num">{metrics.adherence14d}%</div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Historical Calendar & Weekly/Monthly Visual Analytics for Selected Habit */}
      {selectedHabit && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">التقويم التاريخي: {selectedHabit.title}</h2>
                <p className="text-xs text-slate-500">
                  {selectedHabit.type === 'avoid'
                    ? 'الأيام تُحسب ملتزمة تلقائيًا بعد إنشاء العادة — اضغط أي يوم لتسجيل انتكاسة أو إزالتها'
                    : 'اضغط أي يوم سابق لإدخال أو تعديل التسجيل فورًا'}
                </p>
              </div>
              <span className="text-xs font-mono-num font-bold text-sky-600 dark:text-sky-400 shrink-0">
                التزام 14 يومًا: {calculateHabitMetrics(selectedHabit, TODAY_ISO).adherence14d}%
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {historyDays.map((dayIso) => {
                const isFuture = dayIso > TODAY_ISO;
                const done = isHabitCompletedOnDate(selectedHabit, dayIso);
                const relapsed = isHabitRelapsedOnDate(selectedHabit, dayIso);
                const val = selectedHabit.logs[dayIso];
                return (
                  <button
                    key={dayIso}
                    type="button"
                    disabled={isFuture}
                    onClick={() => {
                      if (selectedHabit.type === 'quantity') {
                        setEditingCell({
                          habitId: selectedHabit.id,
                          dateIso: dayIso,
                          value: String(typeof val === 'number' ? val : selectedHabit.target ?? 1),
                        });
                      } else {
                        toggleHabitDate(selectedHabit.id, dayIso);
                      }
                    }}
                    className={`p-2.5 rounded-xl border text-center transition-colors ${
                      isFuture
                        ? 'border-dashed border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                        : relapsed
                          ? 'border-rose-500 bg-rose-500/20 text-rose-600 dark:text-rose-300 font-bold'
                          : done
                            ? 'border-transparent text-white font-bold'
                            : 'border-slate-200 dark:border-slate-800 bg-subtle hover:border-sky-500/50'
                    }`}
                    style={!isFuture && done ? { backgroundColor: selectedHabit.color } : undefined}
                  >
                    <div className="text-xs font-mono-num">{dayIso.slice(5)}</div>
                    <div className="text-[10px] mt-0.5 font-mono-num opacity-90">
                      {isFuture
                        ? 'قادم'
                        : relapsed
                          ? 'انتكاسة'
                          : selectedHabit.type === 'quantity'
                            ? typeof val === 'number'
                              ? val
                              : 0
                            : done
                              ? selectedHabit.type === 'avoid'
                                ? 'ملتزم'
                                : 'تم'
                              : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weekly/Monthly Adherence Bar Report */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
            <h2 className="text-base font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-500" />
              <span>تقرير الالتزام الأسبوعي والشهري</span>
            </h2>
            <div className="space-y-3">
              {activeHabits.map((h) => {
                const m = calculateHabitMetrics(h, TODAY_ISO);
                return (
                  <div key={h.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium truncate">
                        {h.title}
                        {h.type === 'avoid' ? ' (منع)' : ''}
                      </span>
                      <span className="font-mono-num text-slate-500 shrink-0">
                        {m.adherence14d}% · سلسلة {m.streak}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-muted dark:bg-strong overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${m.adherence14d}%`, backgroundColor: h.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Custom Habit Creator / Customizer Modal with Rich Icon Library */}
      {habitModal && (
        <CustomHabitModal
          initialHabit={habitModal.mode === 'edit' ? habitModal.habit : undefined}
          template={habitModal.mode === 'create' ? habitModal.template : undefined}
          onClose={() => setHabitModal(null)}
          onSave={(payload) => {
            if (habitModal.mode === 'edit') {
              updateHabit(habitModal.habit.id, payload);
            } else {
              addHabit(payload);
              if (habitModal.template) setShowCatalog(false);
            }
            setHabitModal(null);
          }}
        />
      )}

      {/* Quantity Edit Modal for Any Past/Current Day */}
      {editingCell && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingCell(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              toggleHabitDate(editingCell.habitId, editingCell.dateIso, Number(editingCell.value) || 0);
              setEditingCell(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold">تعديل كمية يوم {editingCell.dateIso}</h3>
            <input
              type="number"
              min={0}
              autoFocus
              value={editingCell.value}
              onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 font-mono-num text-base outline-none focus:border-sky-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
              >
                حفظ التسجيل
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function CustomHabitModal({
  initialHabit,
  template,
  onClose,
  onSave,
}: {
  initialHabit?: HabitItem;
  template?: HabitCatalogEntry;
  onClose: () => void;
  onSave: (payload: Omit<HabitItem, 'id' | 'logs'>) => void;
}) {
  const { paraItems } = useLifeOS();
  const [areaId, setAreaId] = useState(initialHabit?.areaId ?? '');
  const [reminderTime, setReminderTime] = useState(initialHabit?.reminderTime ?? '');
  const defaults = initialHabit ?? template;
  const [title, setTitle] = useState(defaults?.title ?? '');
  const [type, setType] = useState<HabitType>(defaults?.type ?? 'binary');
  const [color, setColor] = useState(defaults?.color ?? '#0EA5E9');
  const [iconName, setIconName] = useState(defaults?.iconName ?? 'Flame');
  const [target, setTarget] = useState(String(defaults?.target ?? 20));
  const [unit, setUnit] = useState(defaults?.unit ?? 'دقيقة');
  const [schedule, setSchedule] = useState(defaults?.schedule ?? 'يوميًا');
  const [iconSearch, setIconSearch] = useState('');
  const [iconFilter, setIconFilter] = useState<'all' | 'habits' | 'avoid' | 'finance' | 'general'>('all');
  const [error, setError] = useState<string | null>(null);
  const modalTitle = initialHabit ? 'تخصيص العادة' : template ? 'إضافة ' + template.title : 'إنشاء عادة خاصة جديدة';

  const iconList = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return Object.entries(ICON_REGISTRY).filter(([key, meta]) => {
      if (iconFilter !== 'all' && meta.group !== iconFilter) return false;
      if (!q) return true;
      return (
        key.toLowerCase().includes(q) ||
        meta.labelAr.toLowerCase().includes(q) ||
        meta.keywords.toLowerCase().includes(q)
      );
    });
  }, [iconSearch, iconFilter]);

  const handleModeSwitch = (nextType: HabitType) => {
    setType(nextType);
    if (nextType === 'avoid') {
      setSchedule('يوميًا · امتناع تلقائي');
      if (!initialHabit) {
        setColor('#E11D48');
        setIconName('Ban');
        setIconFilter('avoid');
      }
    } else if (schedule.includes('امتناع')) {
      setSchedule('يوميًا');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setError('اكتب اسم العادة أولًا (حرفان على الأقل).');
      return;
    }
    onSave({
      title: trimmed,
      type,
      color,
      iconName,
      target: type === 'quantity' ? Math.max(1, Number(target) || 1) : undefined,
      unit: type === 'quantity' ? unit.trim() || 'مرة' : undefined,
      schedule: schedule.trim() || (type === 'avoid' ? 'يوميًا · امتناع تلقائي' : 'يوميًا'),
      createdAt: initialHabit?.createdAt ?? TODAY_ISO,
      areaId: areaId || undefined,
      reminderTime: reminderTime || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label={modalTitle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">
            {modalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Visual Preview Card */}
        <div
          className="p-4 rounded-2xl text-white flex items-center justify-between gap-3"
          style={{ background: `linear-gradient(135deg, ${color} 0%, ${color}cc 100%)` }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <DynamicIcon name={iconName} className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold truncate">
                {title.trim() || (type === 'avoid' ? 'مثال: الامتناع عن السكر المضاف' : 'مثال: المشي 20 دقيقة صباحًا')}
              </div>
              <div className="text-xs text-white/85">
                {type === 'avoid'
                  ? 'عادة منع · تُحسب ملتزمة تلقائيًا كل يوم جديد'
                  : type === 'quantity'
                    ? `هدف يومي: ${target || 1} ${unit || 'مرة'}`
                    : schedule}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white/20 text-[11px] font-bold shrink-0">
            {type === 'avoid' ? 'ملتزم تلقائيًا ✓' : 'معاينة'}
          </span>
        </div>

        {/* Habit Mode Selector (Binary / Quantity / Avoid) */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">نوع العادة</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([
              ['binary', 'عادة إيجابية (تم)', 'تضغط تم عند تنفيذها', Check],
              ['quantity', 'عادة كمّية (هدف)', 'رقم + وحدة مثل صفحات أو دقائق', BarChart3],
              ['avoid', 'عادة أمنعها (امتناع)', 'تُحسب تم تلقائيًا يوميًا وتعدّلها لو انتكست', Ban],
            ] as [HabitType, string, string, React.ComponentType<{ className?: string }>][]).map(
              ([modeId, lbl, hint, ModeIcon]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() => handleModeSwitch(modeId)}
                  className={`p-3 rounded-xl border text-right transition-colors ${
                    type === modeId
                      ? modeId === 'avoid'
                        ? 'border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-200'
                        : 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-200'
                      : 'border-slate-200 dark:border-slate-800 bg-subtle text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <ModeIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{lbl}</span>
                  </div>
                  <div className="text-[11px] opacity-80 mt-1 leading-snug">{hint}</div>
                </button>
              )
            )}
          </div>
        </div>

        {/* Title & Schedule / Target */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1 sm:col-span-2">
            <span className="text-slate-500">اسم العادة</span>
            <input
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder={
                type === 'avoid'
                  ? 'مثال: منع السوشيال ميديا أثناء العمل أو الامتناع عن التدخين'
                  : 'اكتب اسم العادة التي تريد بناءها...'
              }
              className="w-full h-10 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
            />
          </label>

          {type === 'quantity' && (
            <>
              <label className="space-y-1">
                <span className="text-slate-500">الهدف اليومي</span>
                <input
                  type="number"
                  min={1}
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">الوحدة</span>
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="صفحة، دقيقة، مل، خطوة..."
                  className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700"
                />
              </label>
            </>
          )}

          <label className="space-y-1 text-xs">
            <span className="text-slate-500">Area</span>
            <ThemedSelect aria-label="المسؤولية المرتبطة" value={areaId} onValueChange={setAreaId} className="w-full h-9 px-2 rounded-lg dark:bg-inset border border-slate-200 dark:border-slate-700">
              <option value="">بدون مسؤولية</option>{paraItems.filter(item => item.kind === 'area' && !item.deletedAt)
                .map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </ThemedSelect>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-500">وقت التذكير</span>
            <TimeField aria-label="وقت تذكير العادة" value={reminderTime} onValueChange={setReminderTime}
              className="w-full h-9 px-2 rounded-lg dark:bg-inset border border-slate-200 dark:border-slate-700" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="text-slate-500">التكرار</span>
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700"
            />
          </label>
        </div>

        {/* Color Swatches */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">لون البطاقة</span>
          <div className="flex flex-wrap gap-2">
            {HABIT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={`اختيار اللون ${hex}`}
                className={`w-7 h-7 rounded-full transition-transform ${
                  color === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        {/* Rich Searchable Icon Library (75+ Icons) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              اختر الأيقونة ({iconList.length} متاحة)
            </span>
            <div className="flex items-center gap-1 text-[11px]">
              {([
                ['all', 'الكل'],
                ['habits', 'عادات'],
                ['avoid', 'منع'],
                ['finance', 'حياة ومال'],
                ['general', 'عام'],
              ] as const).map(([f, lbl]) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setIconFilter(f)}
                  className={`px-2 py-0.5 rounded-md font-medium ${
                    iconFilter === f ? 'bg-sky-600 text-white' : 'bg-muted dark:bg-strong text-slate-500'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={iconSearch}
              onChange={(e) => setIconSearch(e.target.value)}
              placeholder="ابحث عن أيقونة بالعربي أو الإنجليزي (مثل: نوم، سكر، رياضة، برمجة)..."
              className="w-full h-9 pr-9 pl-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto p-2 rounded-xl bg-inset border border-slate-200 dark:border-slate-800">
            {iconList.map(([key, meta]) => {
              const selected = iconName === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setIconName(key)}
                  title={meta.labelAr}
                  aria-label={meta.labelAr}
                  className={`h-10 rounded-lg flex items-center justify-center transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-surface text-slate-600 dark:text-slate-300 hover:border-sky-500 border border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <DynamicIcon name={key} className="w-4 h-4" />
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="text-xs text-rose-500">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {initialHabit && <TrashRecordButton kind="habits" id={initialHabit.id} label={initialHabit.title} text="نقل للسلة" after={onClose} />}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
          >
            إلغاء
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            {initialHabit ? 'حفظ التعديلات' : 'إضافة العادة'}
          </button>
        </div>
      </form>
    </div>
  );
}
