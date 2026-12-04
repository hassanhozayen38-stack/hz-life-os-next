import { ThemedSelect } from '../components/Picker';
import { RecordEditButton } from '../components/RecordEditButton';
import { downloadText } from '../vault/download';
import { csvCell } from '../vault/csv';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Smartphone,
  Square,
} from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import { TODAY_ISO } from '../utils/lifeOsLogic';

export function FocusApp() {
  const {
    vault,
    focusTimer,
    setFocusTimer,
    focusSessions,
    startPauseFocus,
    resetFocus,
    skipFocusPhase,
    finishFocusEarly,
    tasks,
    paraItems,
    settings,
    updateSettings,
  } = useLifeOS();

  const [showSettings, setShowSettings] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [pinConfirmOpen, setPinConfirmOpen] = useState(false);

  const activeTasks = useMemo(() => tasks.filter((t) => !t.deletedAt && t.status !== 'done'), [tasks]);
  const projects = useMemo(() => paraItems.filter((p) => p.kind === 'project'), [paraItems]);

  const selectedTask = tasks.find((t) => t.id === focusTimer.selectedTaskId);
  const selectedProject = projects.find((p) => p.id === focusTimer.selectedProjectId);

  const totalPhaseSeconds =
    (focusTimer.mode === 'focus'
      ? focusTimer.focusMinutes
      : focusTimer.mode === 'short_break'
        ? focusTimer.shortBreakMinutes
        : focusTimer.longBreakMinutes) * 60;
  const progressPct = Math.max(0, Math.min(100, ((totalPhaseSeconds - focusTimer.secondsLeft) / totalPhaseSeconds) * 100));

  const mins = String(Math.floor(focusTimer.secondsLeft / 60)).padStart(2, '0');
  const secs = String(focusTimer.secondsLeft % 60).padStart(2, '0');

  const todayMinutes = useMemo(
    () => focusSessions.filter((s) => s.date === TODAY_ISO).reduce((acc, s) => acc + s.durationMinutes, 0),
    [focusSessions]
  );

  const byProject = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of focusSessions) {
      const key = s.projectId ?? 'none';
      map.set(key, (map.get(key) ?? 0) + s.durationMinutes);
    }
    return Array.from(map.entries()).map(([pid, total]) => ({
      name: projects.find((p) => p.id === pid)?.title ?? 'تركيز عام',
      total,
    }));
  }, [focusSessions, projects]);

  const switchMode = (mode: 'focus' | 'short_break' | 'long_break') => {
    const m =
      mode === 'focus'
        ? focusTimer.focusMinutes
        : mode === 'short_break'
          ? focusTimer.shortBreakMinutes
          : focusTimer.longBreakMinutes;
    setFocusTimer((prev) => ({ ...prev, mode, secondsLeft: m * 60, running: false, endsAt: undefined, pinnedFullscreen: false }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">التركيز — Pomodoro</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
            إنجاز اليوم: {todayMinutes} دقيقة · الجولة الحالية: {focusTimer.round} / {focusTimer.roundsBeforeLongBreak}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPinConfirmOpen(true)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-medium flex items-center gap-1.5"
          >
            <Smartphone className="w-3.5 h-3.5 text-violet-400" />
            <span>وضع ملء الشاشة وتثبيت الجلسة (مغلق افتراضيًا)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface text-xs font-medium flex items-center gap-1.5"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>إعدادات المؤقت</span>
          </button>
        </div>
      </div>

      {showSettings && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500">مدة التركيز (دقيقة)</span>
            <input
              type="number"
              min={5}
              max={90}
              value={focusTimer.focusMinutes}
              onChange={(e) => {
                const v = Math.max(5, Number(e.target.value) || 25);
                setFocusTimer((prev) => ({
                  ...prev,
                  focusMinutes: v,
                  secondsLeft: prev.mode === 'focus' && !prev.running ? v * 60 : prev.secondsLeft,
                }));
              }}
              className="w-full h-9 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">راحة قصيرة (دقيقة)</span>
            <input
              type="number"
              min={1}
              max={30}
              value={focusTimer.shortBreakMinutes}
              onChange={(e) => setFocusTimer((prev) => ({ ...prev, shortBreakMinutes: Math.max(1, Number(e.target.value) || 5) }))}
              className="w-full h-9 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">راحة طويلة (دقيقة)</span>
            <input
              type="number"
              min={5}
              max={45}
              value={focusTimer.longBreakMinutes}
              onChange={(e) => setFocusTimer((prev) => ({ ...prev, longBreakMinutes: Math.max(5, Number(e.target.value) || 15) }))}
              className="w-full h-9 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
            />
          </label>
          <div className="space-y-2 flex flex-col justify-center">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={focusTimer.autoStartNext}
                onChange={(e) => setFocusTimer((prev) => ({ ...prev, autoStartNext: e.target.checked }))}
                className="accent-sky-600"
              />
              <span>تشغيل تلقائي للجولة التالية</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                className="accent-sky-600"
              />
              <span>صوت تنبيه HZ Life OS</span>
            </label>
          </div>
        </section>
      )}

      {showSettings && <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-3 text-xs">
        <label className="flex flex-wrap items-center gap-2">صوت الخلفية
          <ThemedSelect aria-label="صوت الخلفية" className="rounded-lg border dark:border-slate-800 dark:bg-inset p-2" value={focusTimer.backgroundSound ?? 'off'}
            onValueChange={selectedValue => setFocusTimer(previous => ({ ...previous, backgroundSound: selectedValue as 'off' | 'brown' | 'white' }))}>
            <option value="off">بدون</option><option value="brown">ضوضاء بنية</option><option value="white">ضوضاء بيضاء</option>
          </ThemedSelect>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="اسم قالب التركيز" placeholder="اسم قالب" className="rounded-lg border dark:border-slate-800 dark:bg-inset p-2" value={presetName} onChange={event => setPresetName(event.target.value)} />
          <button disabled={!presetName.trim()} className="rounded-lg px-3 py-2 bg-sky-600 text-white disabled:opacity-40"
            onClick={() => {
              setFocusTimer(previous => ({ ...previous, presets: [...(previous.presets ?? []),
                { id: crypto.randomUUID(), title: presetName.trim(), focus: previous.focusMinutes, short: previous.shortBreakMinutes, long: previous.longBreakMinutes }] }));
              setPresetName('');
            }}>حفظ قالب</button>
          {focusTimer.presets?.map(preset => <button key={preset.id} className="rounded-lg border dark:border-slate-700 p-2"
            disabled={focusTimer.running} onClick={() => setFocusTimer(previous => ({ ...previous, mode: 'focus',
              secondsLeft: preset.focus * 60, focusMinutes: preset.focus, shortBreakMinutes: preset.short, longBreakMinutes: preset.long }))}>{preset.title}</button>)}
        </div>
        <label className="block"><span>Webhook للتركيز</span><input type="url" dir="ltr" placeholder="https://…" value={focusTimer.webhookUrl ?? ''}
          onChange={event => setFocusTimer(previous => ({ ...previous, webhookUrl: event.target.value, webhookEnabled: false }))}
          className="block w-full rounded-lg border dark:border-slate-800 dark:bg-inset p-2 mt-1" /></label>
        <label className="flex gap-2 items-center"><input type="checkbox" checked={focusTimer.webhookEnabled ?? false}
          disabled={!focusTimer.webhookUrl?.startsWith('https://')} onChange={event => setFocusTimer(previous => ({ ...previous, webhookEnabled: event.target.checked }))} />
          أوافق على إرسال وقت الجلسة ومدتها إلى هذا العنوان عند إكمال التركيز
        </label>
      </section>}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Large Pomodoro Timer Card */}
        <section className="lg:col-span-7 rounded-3xl border border-slate-200 dark:border-slate-800 bg-surface p-6 sm:p-8 flex flex-col items-center gap-6">
          {/* Mode Switcher */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-muted">
            {([
              ['focus', 'تركيز'],
              ['short_break', 'راحة قصيرة'],
              ['long_break', 'راحة طويلة'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchMode(mode)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  focusTimer.mode === mode
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Circular Progress Dial */}
          <div className="relative w-60 h-60 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 220 220">
              <circle
                cx="110"
                cy="110"
                r="96"
                fill="none"
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeWidth="10"
              />
              <circle
                cx="110"
                cy="110"
                r="96"
                fill="none"
                stroke={focusTimer.mode === 'focus' ? '#0EA5E9' : '#8B5CF6'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 96}
                strokeDashoffset={2 * Math.PI * 96 * (1 - progressPct / 100)}
                className="transition-all duration-300"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="text-5xl font-bold font-mono-num tracking-tight text-slate-900 dark:text-white">
                {mins}:{secs}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {focusTimer.mode === 'focus'
                  ? focusTimer.running
                    ? 'جلسة تركيز نشطة'
                    : 'جاهز للبدء'
                  : 'وقت الاستراحة'}
              </span>
            </div>
          </div>

          {/* Primary Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={startPauseFocus}
              className="h-12 px-7 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold flex items-center gap-2 transition-colors"
            >
              {focusTimer.running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              <span>{focusTimer.running ? 'إيقاف مؤقت' : focusTimer.secondsLeft < totalPhaseSeconds ? 'استئناف' : 'بدء التركيز'}</span>
            </button>
            <button
              type="button"
              onClick={resetFocus}
              aria-label="إعادة ضبط المؤقت"
              className="h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-xs font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>إعادة ضبط</span>
            </button>
            <button
              type="button"
              onClick={skipFocusPhase}
              aria-label="تخطي المرحلة الحالية"
              className="h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-xs font-semibold flex items-center gap-1.5"
            >
              <SkipForward className="w-4 h-4" />
              <span>تخطي</span>
            </button>
            <button
              type="button"
              onClick={finishFocusEarly}
              className="h-12 px-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" />
              <span>إنهاء وحفظ</span>
            </button>
          </div>

          {/* Active Task & Project Context */}
          <div className="w-full pt-4 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">المهمة الحالية</span>
              <ThemedSelect aria-label="المهمة الحالية"
                value={focusTimer.selectedTaskId ?? ''}
                onValueChange={selectedValue => {
                  const tid = selectedValue || undefined;
                  const t = tasks.find((x) => x.id === tid);
                  setFocusTimer((prev) => ({
                    ...prev,
                    selectedTaskId: tid,
                    selectedProjectId: t?.projectId ?? prev.selectedProjectId,
                  }));
                }}
                className="w-full h-10 px-2.5 rounded-xl bg-subtle border border-slate-200 dark:border-slate-700"
              >
                <option value="">بدون مهمة محددة</option>
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.completedPomodoros ?? 0}/{t.estimatedPomodoros ?? 1} جولات)
                  </option>
                ))}
              </ThemedSelect>
            </label>

            <label className="space-y-1">
              <span className="text-slate-500">المشروع (Project)</span>
              <ThemedSelect aria-label="المشروع"
                value={focusTimer.selectedProjectId ?? ''}
                onValueChange={selectedValue => setFocusTimer((prev) => ({ ...prev, selectedProjectId: selectedValue || undefined }))}
                className="w-full h-10 px-2.5 rounded-xl bg-subtle border border-slate-200 dark:border-slate-700"
              >
                <option value="">تركيز عام</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </ThemedSelect>
            </label>
          </div>
        </section>

        {/* Focus Reports & Session History */}
        <aside className="lg:col-span-5 space-y-5">
          <button className="px-3 py-2 rounded-lg border dark:border-slate-700 text-xs" onClick={() => {
            const rows = [['date','time','duration_minutes','task_id','project_id'], ...focusSessions.map(session => [
              session.date, session.completedAt, session.durationMinutes, session.taskId ?? '', session.projectId ?? '',
            ])];
            void downloadText('HZ-Life-OS-focus.csv', rows.map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv');
          }}>تصدير جلسات CSV</button>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
            <h2 className="text-sm font-bold">توزيع وقت التركيز حسب المشروع</h2>
            <div className="space-y-3">
              {byProject.map((row) => (
                <div key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium truncate">{row.name}</span>
                    <span className="font-mono-num text-sky-600 dark:text-sky-400 font-semibold">
                      {row.total} دقيقة
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted dark:bg-strong overflow-hidden">
                    <div
                      className="h-full bg-sky-500 rounded-full"
                      style={{ width: `${Math.min(100, (row.total / 120) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-3">
            <h2 className="text-sm font-bold">سجل الجلسات الأخيرة ({focusSessions.length})</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {focusSessions.map((s) => {
                const t = tasks.find((x) => x.id === s.taskId);
                return (
                  <div
                    key={s.id}
                    className="p-2.5 rounded-xl bg-subtle flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{t?.title ?? 'جلسة تركيز حرة'}</div>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {s.date} · {s.completedAt}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-sky-600 dark:text-sky-400 shrink-0">
                      {s.durationMinutes} د
                    </span>
                    <RecordEditButton kind="focusSessions" id={s.id} label="جلسة التركيز"
                      fields={[{ name: 'date', label: 'التاريخ', value: s.date, type: 'date', required: true }]}
                      save={value => vault.update<typeof s>('focusSessions', rows => rows.map(row => row.id === s.id
                        ? { ...row, date: value('date') } : row), [])} />
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Activation Modal for Optional Fullscreen & Pin Focus Mode (Mobile/Android Simulation) */}
      {pinConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPinConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تفعيل وضع ملء الشاشة وتثبيت جلسة التركيز"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <h2 className="text-base font-bold flex items-center gap-2">
              <Maximize2 className="w-4 h-4 text-sky-500" />
              <span>ملء الشاشة وتثبيت جلسة التركيز</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هذا الخيار <strong>مغلق افتراضيًا</strong>. عند تفعيله على أندرويد، يستخدم التطبيق ميزة تثبيت الشاشة (Screen Pinning) المدعومة من النظام لتقليل التشتت ومنع تبديل التطبيقات أثناء التركيز، مع فتح الراحة والخروج بوضوح في أي وقت. نموذج الويب يحاكي التدفق البصري فقط.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinConfirmOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  setFocusTimer((prev) => ({ ...prev, pinnedFullscreen: true, running: true, endsAt: prev.endsAt ?? Date.now() + prev.secondsLeft * 1000 }));
                  setPinConfirmOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
              >
                تفعيل وبدء التركيز بملء الشاشة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Pinned Focus Overlay Simulation */}
      {focusTimer.pinnedFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="جلسة التركيز المثبتة بملء الشاشة"
          className="fixed inset-0 z-50 bg-[#070B15] text-white flex flex-col items-center justify-between p-6 sm:p-10"
        >
          <div className="w-full max-w-2xl flex items-center justify-between text-xs text-slate-400">
            <span>
              وضع التثبيت النشط (محاكاة Android Screen Pinning) · {focusTimer.mode === 'focus' ? 'تركيز' : 'استراحة'}
            </span>
            <button
              type="button"
              onClick={() => setFocusTimer((prev) => ({ ...prev, pinnedFullscreen: false }))}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold flex items-center gap-1.5"
            >
              <Minimize2 className="w-4 h-4" />
              <span>الخروج من التثبيت</span>
            </button>
          </div>

          <div className="text-center space-y-5">
            <div className="text-sm text-sky-400 font-medium">
              {selectedTask?.title ?? selectedProject?.title ?? 'جلسة تركيز عميق'}
            </div>
            <div className="text-7xl sm:text-8xl font-bold font-mono-num tracking-tight">
              {mins}:{secs}
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={startPauseFocus}
                className="h-12 px-8 rounded-2xl bg-sky-600 hover:bg-sky-700 text-sm font-bold flex items-center gap-2"
              >
                {focusTimer.running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                <span>{focusTimer.running ? 'إيقاف مؤقت' : 'استئناف'}</span>
              </button>
              <button
                type="button"
                onClick={skipFocusPhase}
                className="h-12 px-5 rounded-2xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
              >
                {focusTimer.mode === 'focus' ? 'الانتقال للراحة' : 'العودة للتركيز'}
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 text-center max-w-md">
            أثناء الاستراحة يمكنك التمدد أو مغادرة التثبيت بحرية. لا يتم قفل الجهاز قسريًا أبدًا.
          </p>
        </div>
      )}
    </div>
  );
}
