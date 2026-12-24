import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { ACCENTS, resolveAccent, resolveAccentHex, type Accent } from '../data/accents';
import { APP_REGISTRY } from '../data/appRegistry';
import { DynamicIcon, HzLogoMark } from './BrandMark';
import { ColorField } from './ColorPicker';
import { useLifeOS } from '../store/LifeOSContext';
import { appDisplayName, appFullTitle, DEFAULT_DOCK_APPS } from '../i18n';
import type { AppId } from '../types/lifeos';

const APP_TIPS_EN: Record<AppId, string> = {
  home: 'Your daily command center with quick actions and summaries.',
  tasks: 'Manage to-dos, deadlines, reminders, and PARA project links.',
  calendar: 'Monthly/weekly/daily schedule synced with Google Calendar.',
  habits: 'Track daily streaks, targets, and positive routines.',
  library: 'Read Drive PDFs, capture highlights, and save reading notes.',
  para: 'Organize Projects, Areas, Resources, and Archives cleanly.',
  focus: 'Pomodoro focus timer with session logs and break reminders.',
  knowledge: 'Markdown notes and spaced-repetition flashcards (SRS).',
  finances: 'Egyptian bank/fintech cards, transactions, budgets, and debts.',
  relationships: 'Keep track of contacts, birthdays, and Google Contacts.',
  journal: 'Daily journaling with mood, gratitude, and Google Photos.',
  settings: 'Google Drive sync, authorized devices, and app customization.',
};

const APP_TIPS_AR: Record<AppId, string> = {
  home: 'لوحتك اليومية لمتابعة مهامك وعاداتك ومالياتك بنظرة واحدة.',
  tasks: 'إدارة المهام والمواعيد والتذكيرات وربطها بمشاريع PARA.',
  calendar: 'جدول يومي وأسبوعي وشهري متزامن مع Google Calendar.',
  habits: 'متابعة السلاسل اليومية والأهداف وبناء الروتين.',
  library: 'قراءة كتب PDF من Drive وحفظ القصاصات والاقتباسات.',
  para: 'تنظيم المشاريع والمجالات والموارد والأرشيف بأسلوب PARA.',
  focus: 'مؤقت بومودورو للتركيز العميق وتتبع ساعات الإنجاز.',
  knowledge: 'ملاحظات Markdown وبطاقات المراجعة المتباعدة (SRS).',
  finances: 'كروت البنوك والشركات المصرية، المعاملات، الميزانيات والديون.',
  relationships: 'إدارة علاقاتك وأعياد الميلاد والمزامنة مع Google Contacts.',
  journal: 'تدوين يومياتك والمزاج والامتنان وإرفاق صور Google Photos.',
  settings: 'مزامنة Google Drive، إدارة الأجهزة المفوّضة، وتخصيص التطبيق.',
};

export function OnboardingTour({ forceOpen, onClose }: { forceOpen?: boolean; onClose?: () => void }) {
  const { account, settings, updateSettings, tasks, wallets, books, people } = useLifeOS();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(Boolean(forceOpen));

  const storageKey = account ? `hz-onboarding-done.${account.id}` : '';

  useEffect(() => {
    if (forceOpen) {
      setStep(0);
      setOpen(true);
      return;
    }
    if (!account) return;
    if (settings.onboardingCompleted) return;
    if (storageKey && localStorage.getItem(storageKey) === '1') return;
    // Automatically show for brand-new Gmail accounts (empty workspace)
    const isFreshWorkspace = tasks.length === 0 && wallets.length === 0 && books.length === 0 && people.length === 0;
    if (isFreshWorkspace) {
      setOpen(true);
    } else if (storageKey) {
      localStorage.setItem(storageKey, '1');
    }
  }, [forceOpen, account, settings.onboardingCompleted, storageKey, tasks.length, wallets.length, books.length, people.length]);

  if (!open) return null;

  const lang = settings.language === 'en' ? 'en' : 'ar';
  const isEn = lang === 'en';
  const currentDock: AppId[] = settings.dockApps?.length ? settings.dockApps : DEFAULT_DOCK_APPS;
  const activeAccent = resolveAccent(settings.accent);
  const activeHex = resolveAccentHex(activeAccent, settings.customAccentHex);

  const finish = () => {
    if (storageKey) localStorage.setItem(storageKey, '1');
    updateSettings({ onboardingCompleted: true });
    setOpen(false);
    onClose?.();
  };

  const toggleDockApp = (id: AppId) => {
    const exists = currentDock.includes(id);
    if (exists) {
      if (currentDock.length <= 2) return;
      updateSettings({ dockApps: currentDock.filter(item => item !== id) });
    } else {
      if (currentDock.length >= 5) return;
      updateSettings({ dockApps: [...currentDock, id] });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={finish}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Welcome Tour' : 'جولة البدء والتخصيص'}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <HzLogoMark className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                {isEn ? 'Welcome to HZ Life OS' : 'أهلًا بك في HZ Life OS'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? `Step ${step + 1} of 3` : `الخطوة ${step + 1} من 3`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label={isEn ? 'Skip tour' : 'تخطي الجولة'}
            className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-muted flex items-center gap-1"
          >
            <span>{isEn ? 'Skip' : 'تخطي'}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 text-xs font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>{isEn ? 'Customize your workspace in seconds' : 'خصّص مساحتك في ثوانٍ'}</span>
              </div>

              {/* Language & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-xs font-bold">{isEn ? 'Language' : 'لغة التطبيق'}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([['ar', 'العربية'], ['en', 'English']] as const).map(([code, label]) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => updateSettings({ language: code })}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                          lang === code ? 'bg-sky-600 text-white' : 'bg-muted hover:bg-strong'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-xs font-bold">{isEn ? 'Theme' : 'المظهر'}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([['dark', isEn ? 'Dark' : 'داكن'], ['light', isEn ? 'Light' : 'فاتح']] as const).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateSettings({ theme: mode })}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                          settings.theme === mode ? 'bg-sky-600 text-white' : 'bg-muted hover:bg-strong'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Accent Color */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{isEn ? 'Accent Color & App Icon' : 'لون التمييز وأيقونة التطبيق'}</span>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium">
                    <span>{isEn ? 'Custom' : 'لون مخصص'}</span>
                    <ColorField
                      aria-label={isEn ? 'Custom accent color' : 'لون تمييز مخصص'}
                      className="w-14 cursor-pointer"
                      value={activeHex}
                      onValueChange={hex => updateSettings({ accent: 'custom', customAccentHex: hex })}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.entries(ACCENTS) as [Accent, (typeof ACCENTS)[Accent]][])
                    .filter(([k]) => k !== 'custom')
                    .map(([key, item]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => updateSettings({ accent: key })}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                          activeAccent === key
                            ? 'border-sky-500 bg-sky-500/10 font-bold'
                            : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: item.swatch }} />
                        <span>{isEn ? item.labelEn : item.label}</span>
                      </button>
                    ))}
                </div>
              </div>

              {/* Dock Quick Selection */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">{isEn ? 'Bottom Bar Apps (2–5)' : 'تطبيقات الشريط السفلي (2–5)'}</span>
                  <span className="text-slate-500">{currentDock.length}/5</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {APP_REGISTRY.filter(a => a.id !== 'settings').map(app => {
                    const selected = currentDock.includes(app.id);
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => toggleDockApp(app.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                          selected
                            ? 'border-sky-500 bg-sky-500/10 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span style={{ color: app.accent }}>
                          <DynamicIcon name={app.iconName} className="w-3.5 h-3.5" />
                        </span>
                        <span>{appDisplayName(app, lang)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                {isEn ? 'Quick tour of every app in your workspace' : 'جولة سريعة على كل التطبيقات داخل مساحتك'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {APP_REGISTRY.map(app => (
                  <div
                    key={app.id}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-subtle"
                  >
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        color: app.accent,
                        backgroundColor: `color-mix(in srgb, ${app.accent} 14%, transparent)`,
                      }}
                    >
                      <DynamicIcon name={app.iconName} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold">{appFullTitle(app, lang)}</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        {isEn ? APP_TIPS_EN[app.id] : APP_TIPS_AR[app.id]}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <Check className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-bold">
                {isEn ? 'Your Personal Life OS is Ready!' : 'مساحتك الشخصية جاهزة للانطلاق!'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                {isEn
                  ? 'All your records are stored as private Markdown files in your own Google Drive and sync automatically across Web, Android, Linux, and Windows. You can adjust any customization anytime from Settings → App Customization.'
                  : 'كل سجلاتك محفوظة كملفات Markdown خاصة داخل Google Drive بتاعك فقط وتتزامن تلقائيًا بين الويب وأندرويد ولينكس وويندوز. تقدر تعدّل أي تخصيص أو تعيد الجولة في أي وقت من الإعدادات ← تخصيص التطبيق.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(s => Math.max(0, s - 1))}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1"
          >
            {isEn ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            <span>{isEn ? 'Back' : 'السابق'}</span>
          </button>

          <div className="flex gap-1.5">
            {[0, 1, 2].map(i => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${step === i ? 'w-6 bg-sky-500' : 'w-1.5 bg-slate-300 dark:bg-slate-700'}`}
              />
            ))}
          </div>

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep(s => Math.min(2, s + 1))}
              className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <span>{isEn ? 'Next' : 'التالي'}</span>
              {isEn ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {isEn ? 'Start Using App' : 'ابدأ الآن'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
