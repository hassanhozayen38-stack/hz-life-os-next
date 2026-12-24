import { DateField } from './DateTimePicker';
import { notificationStatus, openNotificationGuide, sendWebNotification, taskNotificationHint, type NotificationStatus } from './NotificationGuide';
import { finishReminders, parseTaskDuration, reminderDraft, TaskDurationField, TaskReminderFields, TaskSubtaskFields } from './TaskPlanningFields';
import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Clock,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Command,
  Eye,
  EyeOff,
  Grid2x2,
  Keyboard,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Sun,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_REGISTRY, getAppMeta } from '../data/appRegistry';
import { appDisplayName, appFullTitle, DEFAULT_DOCK_APPS, uiText } from '../i18n';
import { translateDomSubtreeToEnglish } from '../i18n/enTranslator';
import { useLifeOS } from '../store/LifeOSContext';
import type { AppId, Subtask, TaskItem } from '../types/lifeos';
import { todayIso, validateTaskTitle } from '../utils/lifeOsLogic';
import { reloadWebSession, relinkWebSession } from '../vault/google';
import { nativeRequest, platform } from '../vault/platform';
import { DynamicIcon, HzLogoMark } from './BrandMark';
import { OnboardingTour } from './OnboardingTour';

export function Shell({ children }: { children: React.ReactNode }) {
  const {
    activeApp,
    navigateToApp,
    settings,
    updateSettings,
    notifications,
    snoozeNotification,
    dismissNotification,
    searchOpen,
    setSearchOpen,
    quickAddOpen,
    setQuickAddOpen,
    notificationsOpen,
    setNotificationsOpen,
    shortcutsOpen,
    setShortcutsOpen,
    allAppsOpen,
    setAllAppsOpen,
    uiState,
    setUiState,
    toasts,
    pushToast,
    dismissToast,
    tasks,
    notes,
    books,
    paraItems,
    people,
    addTask,
    addInboxCapture,
    focusTimer,
    startPauseFocus,
    sync,
    syncNow,
    connectAccount,
  } = useLifeOS();

  const [manualSyncing, setManualSyncing] = useState(false);
  const [relinking, setRelinking] = useState(false);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>({});
  const lang = settings.language === 'en' ? 'en' : 'ar';

  useLayoutEffect(() => {
    if (lang !== 'en') return;
    const root = document.body;
    translateDomSubtreeToEnglish(root);
    let scheduled = false;
    const obs = new MutationObserver(mutations => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target) {
            translateDomSubtreeToEnglish(m.target);
          } else if (m.type === 'childList') {
            for (const node of m.addedNodes) translateDomSubtreeToEnglish(node);
          }
        }
      });
    });
    obs.observe(root, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [lang, activeApp]);
  const currentMeta = getAppMeta(activeApp);
  const unreadNotifCount = notifications.filter((n) => n.status === 'upcoming').length;
  const dockIds = settings.dockApps?.length ? settings.dockApps : DEFAULT_DOCK_APPS;
  const dockApps = dockIds
    .map((id) => APP_REGISTRY.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  useEffect(() => {
    if (!notificationsOpen) return;
    let active = true;
    const refresh = () => void notificationStatus().then(status => { if (active) setNotifStatus(status); });
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [notificationsOpen]);

  const isOffline = sync.offline || uiState === 'offline';
  const hasSyncError = Boolean((sync.connected && (sync.syncError || sync.conflictFile)) || uiState === 'error');
  const isSyncing = Boolean(manualSyncing || sync.syncing);
  const isSynced = Boolean(sync.connected && !isOffline && !hasSyncError && !isSyncing && sync.pendingCount === 0 && sync.synced);

  const handleSyncRecoveryAction = (action?: 'reload' | 'relink') => {
    if (action === 'reload') {
      reloadWebSession();
      return;
    }
    if (action === 'relink') {
      if (platform === 'Web') {
        relinkWebSession();
        return;
      }
      if (relinking) return;
      setRelinking(true);
      pushToast({ message: 'أكمل الموافقة بحساب Google في المتصفح ثم عُد للتطبيق…', tone: 'info' });
      void connectAccount()
        .then(ok => {
          if (ok) pushToast({ message: 'تم تجديد ربط حساب Google بنجاح.', tone: 'success' });
          else pushToast({ message: 'تفويض Google لم يكتمل. تقدر تحاول تاني.', tone: 'error' });
        })
        .catch((error: Error) => {
          pushToast({ message: error.message || 'تعذر تجديد ربط حساب Google.', tone: 'error' });
        })
        .finally(() => setRelinking(false));
      return;
    }
    navigateToApp('settings');
  };

  const handleHeaderSyncClick = async () => {
    if (!sync.connected) {
      navigateToApp('settings');
      return;
    }
    if (sync.conflictFile) {
      navigateToApp('settings');
      return;
    }
    if (isSyncing) return;
    setManualSyncing(true);
    try {
      const [result] = await Promise.all([
        syncNow(),
        new Promise(resolve => window.setTimeout(resolve, 420)),
      ]);
      if (!result.ok && result.error) {
        pushToast({
          message: result.error,
          tone: 'error',
          undoLabel: result.action === 'reload' ? 'تحديث الجلسة' : result.action === 'relink' ? 'تجديد الربط' : undefined,
          onUndo: result.action ? () => handleSyncRecoveryAction(result.action) : undefined,
        });
      }
    } finally {
      setManualSyncing(false);
    }
  };

  const syncTitle = isSyncing
    ? 'جارٍ المزامنة الآن...'
    : !sync.connected
      ? 'المزامنة السحابية غير مرتبطة — افتح إعدادات المزامنة'
      : isOffline
        ? 'غير متصل بالإنترنت — تعديلاتك محفوظة محليًا'
        : sync.conflictFile
          ? 'يوجد تعارض مزامنة — افتح الإعدادات للمراجعة'
          : hasSyncError
            ? (sync.syncError || 'تعذّر إكمال المزامنة — اضغط لإعادة المحاولة')
            : sync.pendingCount > 0
              ? `توجد ${sync.pendingCount} تعديلات بانتظار المزامنة — اضغط للمزامنة الآن`
              : isSynced
                ? `متزامن · آخر مزامنة: ${sync.lastSyncAt} — اضغط للمزامنة الآن`
                : 'اضغط للمزامنة مع Google Drive الآن';

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-canvas text-slate-900 dark:text-slate-100">
      {/* Compact Top Bar — clean Favorites Dock header without fixed global right sidebar */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-surface/90 dark:bg-inset/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
          {/* Zone 1: Brand & Active App Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => navigateToApp('home')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0"
              aria-label="العودة إلى الرئيسية HZ Life OS"
            >
              <HzLogoMark className="w-8 h-8 shrink-0" />
              <span className={`font-display font-bold text-sm sm:text-base tracking-tight${window.hzGoogle?.cloud && activeApp !== 'home' ? ' max-[400px]:hidden' : ''}`}>HZ Life OS</span>
            </button>

            {activeApp !== 'home' && (
              <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate max-w-[110px] sm:max-w-none">
                  {appFullTitle(currentMeta, lang)}
                </span>
              </div>
            )}
          </div>

          {/* Zone 2: Focused Utility Actions (Search, Privacy, Theme, Notifications, Quick Add) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Running Focus Mini-Indicator (functional button to jump to Focus or pause) */}
            {focusTimer.running && activeApp !== 'focus' && (
              <button
                type="button"
                onClick={() => navigateToApp('focus', { fromContext: 'العودة من جلسة التركيز' })}
                className="hidden sm:flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-600 dark:text-amber-300 text-xs font-mono-num font-semibold whitespace-nowrap shrink-0"
                aria-label="الانتقال إلى مؤقت التركيز النشط"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {String(Math.floor(focusTimer.secondsLeft / 60)).padStart(2, '0')}:
                  {String(focusTimer.secondsLeft % 60).padStart(2, '0')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleHeaderSyncClick()}
              aria-label={syncTitle}
              aria-busy={isSyncing}
              title={syncTitle}
              data-sync-state={isSyncing ? 'syncing' : !sync.connected ? 'local' : isOffline ? 'offline' : hasSyncError ? 'error' : isSynced ? 'synced' : 'pending'}
              className={`relative h-9 w-9 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                isSyncing
                  ? 'border-slate-300 dark:border-slate-700 bg-subtle text-slate-400 dark:text-slate-400'
                  : isSynced
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15'
                    : hasSyncError
                      ? 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/15'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong/80 text-slate-500 dark:text-slate-400'
              }`}
            >
              {isSyncing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !sync.connected || isOffline ? (
                <CloudOff className="w-4 h-4" />
              ) : hasSyncError ? (
                <CloudAlert className="w-4 h-4" />
              ) : isSynced ? (
                <CloudCheck className="w-4 h-4 hz-cloud-synced" />
              ) : (
                <Cloud className="w-4 h-4 hz-cloud-idle" />
              )}
              {!isSyncing && sync.connected && !isOffline && !hasSyncError && sync.pendingCount > 0 && (
                <span className="absolute -top-0.5 -left-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-surface" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="البحث العام (Ctrl+K)"
              className="h-9 w-9 sm:w-auto sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong/80 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 transition-colors"
            >
              <Search className="w-4 h-4" />
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400">{uiText(lang, 'searchPlaceholder')}</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ privacyHidden: !settings.privacyHidden })}
              aria-label={settings.privacyHidden ? 'إظهار البيانات المالية والحساسة' : 'إخفاء البيانات المالية والحساسة'}
              className="hidden sm:flex h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong/80 items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
              title={settings.privacyHidden ? 'البيانات الحساسة مخفية — اضغط للإظهار' : 'البيانات الحساسة ظاهرة — اضغط للإخفاء'}
            >
              {settings.privacyHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 text-sky-500" />}
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              aria-label={settings.theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
              className="hidden sm:flex h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong/80 items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`مركز التنبيهات (${unreadNotifCount} قادمة)`}
              className="relative h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-muted dark:hover:bg-strong/80 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              aria-label="إضافة سريعة (Ctrl+N)"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{uiText(lang, 'quickAdd')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Offline / Error State Banner when simulated or offline */}
      {uiState === 'offline' && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>وضع عدم الاتصال (Offline): تعديلاتك محفوظة محليًا بصيغة Markdown وستُزامن تلقائيًا عند عودة الشبكة.</span>
          </div>
          <button
            type="button"
            onClick={() => setUiState('normal')}
            className="font-semibold underline whitespace-nowrap"
          >
            استعادة الاتصال
          </button>
        </div>
      )}

      {uiState === 'error' && (
        <div className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>تعذّر تحديث بيانات Google Drive مؤقتًا بسبب انتهاء مهلة الشبكة. بياناتك المحلية آمنة بالكامل.</span>
          </div>
          <button
            type="button"
            onClick={() => setUiState('normal')}
            className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-semibold whitespace-nowrap"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {uiState === 'normal' && sync.connected && !isOffline && sync.syncError && (
        <div
          role="alert"
          className="bg-rose-500/15 border-b border-rose-500/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="leading-snug">{sync.syncError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {sync.syncErrorAction === 'reload' && (
              <button
                type="button"
                onClick={() => handleSyncRecoveryAction('reload')}
                className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث الجلسة</span>
              </button>
            )}
            {sync.syncErrorAction === 'relink' && (
              <button
                type="button"
                disabled={relinking}
                onClick={() => handleSyncRecoveryAction('relink')}
                className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-semibold whitespace-nowrap"
              >
                {relinking ? 'جارٍ التجديد…' : 'تجديد الربط'}
              </button>
            )}
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleHeaderSyncClick()}
              className={`px-2.5 py-1 rounded-md font-semibold whitespace-nowrap ${
                sync.syncErrorAction
                  ? 'border border-rose-500/40 text-rose-700 dark:text-rose-200 hover:bg-rose-500/15'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }`}
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area — leaves bottom breathing room for Favorites Dock */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-6 pb-24 sm:pb-24">
        {uiState === 'loading' ? (
          <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="جارٍ تحميل البيانات">
            <div className="flex items-center justify-between">
              <div className="h-7 w-48 rounded-lg bg-strong" />
              <button
                type="button"
                onClick={() => setUiState('normal')}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 underline"
              >
                إنهاء محاكاة التحميل
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-44 rounded-2xl bg-strong/80 dark:bg-strong/70" />
              ))}
            </div>
            <div className="h-64 rounded-2xl bg-strong/70 dark:bg-strong/60" />
          </div>
        ) : (
          children
        )}
      </main>

      {/* Persistent Favorites Dock (visible inside Home, Apps, and Detail Screens) */}
      <nav
        aria-label={lang === 'en' ? 'Favorites Dock' : 'شريط المفضّلة الثابت'}
        className="fixed bottom-0 inset-x-0 z-40 h-16 bg-dock/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/90"
      >
        <div
          className="max-w-3xl mx-auto h-full px-1 sm:px-4 grid items-center gap-0.5 sm:gap-1"
          style={{ gridTemplateColumns: `repeat(${dockApps.length + 1}, minmax(0, 1fr))` }}
        >
          {dockApps.map((app) => {
            const isActive = activeApp === app.id && !allAppsOpen;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => navigateToApp(app.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors px-0.5 ${
                  isActive
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-muted/60'
                }`}
                style={
                  isActive
                    ? { backgroundColor: `color-mix(in srgb, ${app.accent} 16%, transparent)` }
                    : undefined
                }
              >
                <span style={{ color: app.accent }} className="transition-transform">
                  <DynamicIcon name={app.iconName} className="w-5 h-5" />
                </span>
                <span
                  className="text-[10px] sm:text-[11px] leading-tight truncate max-w-full"
                  style={isActive ? { color: app.accent } : undefined}
                >
                  {appDisplayName(app, lang)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setAllAppsOpen(!allAppsOpen)}
            aria-expanded={allAppsOpen}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors px-0.5 ${
              allAppsOpen
                ? 'text-violet-600 dark:text-violet-400 bg-violet-500/12 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-muted/60'
            }`}
          >
            <Grid2x2 className="w-5 h-5 text-violet-500" />
            <span className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap">{uiText(lang, 'allApps')}</span>
          </button>
        </div>
      </nav>
      <OnboardingTour />

      {/* All Apps Grid / Quick Switcher Overlay */}
      {allAppsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAllAppsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="شبكة كل تطبيقات HZ Life OS"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 sm:p-6 max-h-[85vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{uiText(lang, 'allAppsTitle')}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {uiText(lang, 'allAppsSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllAppsOpen(false)}
                aria-label={lang === 'en' ? 'Close all apps' : 'إغلاق شبكة التطبيقات'}
                className="w-9 h-9 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {APP_REGISTRY.map((app) => {
                const isCurrent = activeApp === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => navigateToApp(app.id)}
                    className={`p-3.5 rounded-xl border ${lang === 'en' ? 'text-left' : 'text-right'} flex flex-col gap-2 transition-colors ${
                      isCurrent
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 bg-subtle/70 dark:bg-subtle hover:border-sky-500/50'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                      style={{ backgroundColor: app.accent }}
                    >
                      <DynamicIcon name={app.iconName} className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">{appFullTitle(app, lang)}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {lang === 'en' ? app.shortDescEn : app.shortDesc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              {platform !== 'Android' && (
                <button
                  type="button"
                  onClick={() => {
                    setAllAppsOpen(false);
                    setShortcutsOpen(true);
                  }}
                  className="hidden sm:flex items-center gap-1.5 hover:text-sky-500"
                >
                  <Keyboard className="w-4 h-4" />
                  <span>{lang === 'en' ? 'Keyboard Shortcuts (?)' : 'اختصارات لوحة المفاتيح (?)'}</span>
                </button>
              )}
              <span className="text-[11px] text-slate-400">
                {lang === 'en' ? 'HZ Life OS · Favorites Dock' : 'HZ Life OS · شريط المفضّلة الثابت'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Global Search Modal (Ctrl+K) */}
      {searchOpen && (
        <GlobalSearchModal
          lang={lang}
          onClose={() => setSearchOpen(false)}
          tasks={tasks}
          notes={notes}
          books={books}
          paraItems={paraItems}
          people={people}
          onNavigate={navigateToApp}
        />
      )}

      {/* Global Quick Add Modal (Ctrl+N) */}
      {quickAddOpen && (
        <GlobalQuickAddModal
          lang={lang}
          onClose={() => setQuickAddOpen(false)}
          onAddTask={task => {
            addTask(task);
            if (task.reminders?.length) void taskNotificationHint().then(message => {
              if (message) pushToast({ message, tone: 'info', undoLabel: 'إعداد الإشعارات', onUndo: openNotificationGuide });
            });
          }}
          onAddCapture={addInboxCapture}
          onOpenInbox={() => { setQuickAddOpen(false); navigateToApp('knowledge', { focusItemId: 'inbox' }); }}
          onStartFocus={() => {
            if (!focusTimer.running) startPauseFocus();
            navigateToApp('focus');
          }}
        />
      )}

      {/* Global Notification Center Drawer (Upcoming, Recent, Android Permissions & Linux Tray) */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex justify-end"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="مركز التنبيهات العام"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-surface border-r border-slate-200 dark:border-slate-800 p-5 flex flex-col overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{lang === 'en' ? 'Notification Center' : 'مركز التنبيهات'}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'en' ? 'Upcoming & recent alerts with source quick-open' : 'التنبيهات القادمة والحديثة مع فتح السجل المصدر'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="إغلاق التنبيهات"
                className="w-9 h-9 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Platform states: real Android / Linux / Web Notification status */}
            <div className="grid grid-cols-1 gap-2.5 my-4">
              {platform === 'Android' ? (
                <div className={`p-3 rounded-xl border space-y-2.5 ${
                  notifStatus.enabled === false
                    ? 'border-rose-500/35 bg-rose-500/10'
                    : notifStatus.exact === false
                      ? 'border-amber-500/35 bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-subtle'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Smartphone className={`w-4 h-4 shrink-0 ${
                        notifStatus.enabled === false ? 'text-rose-500' : notifStatus.exact === false ? 'text-amber-500' : 'text-emerald-500'
                      }`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          إشعارات نظام Android
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300">
                          {notifStatus.enabled === false
                            ? 'موقوفة من النظام — اضغط «تفعيل الإذن» لتظهر إشعارات التطبيق'
                            : notifStatus.exact === false
                              ? 'مفعّلة · لكن إذن المنبّهات الدقيقة موقوف (قد تتأخر التنبيهات)'
                              : 'ممنوحة · التنبيهات الدقيقة مفعّلة على النظام'}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {notifStatus.enabled === false ? (
                      <button
                        type="button"
                        onClick={() => void nativeRequest('notifications.open', { step: 'notifications' }).catch(() => openNotificationGuide())}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                      >
                        تفعيل الإذن
                      </button>
                    ) : notifStatus.exact === false ? (
                      <button
                        type="button"
                        onClick={() => void nativeRequest('notifications.open', { step: 'alarms' }).catch(() => openNotificationGuide())}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                      >
                        تفعيل المنبّهات الدقيقة
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        void nativeRequest('notifications.test')
                          .then(() => pushToast({ message: 'تم إرسال إشعار تجريبي إلى نظام Android.', tone: 'success' }))
                          .catch((err: Error) => pushToast({ message: err.message || 'تعذر إرسال الإشعار التجريبي', tone: 'error', undoLabel: 'إعداد الإشعارات', onUndo: openNotificationGuide }));
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-slate-700 dark:text-slate-200 font-medium"
                    >
                      إشعار تجريبي
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        openNotificationGuide();
                      }}
                      className="mr-auto text-sky-600 dark:text-sky-400 font-medium hover:underline"
                    >
                      إعداد الإشعارات
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-subtle space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Bell className={`w-4 h-4 shrink-0 ${notifStatus.enabled ? 'text-emerald-500' : 'text-sky-500'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          إشعارات {platform === 'Web' ? 'المتصفح' : 'النظام'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {platform === 'Web' && window.top !== window
                            ? 'التنبيهات تظهر داخل التطبيق في نسخة Apps Script'
                            : notifStatus.enabled
                              ? 'مفعّلة وجاهزة لإرسال التذكيرات'
                              : 'اضغط لضبط وتجربة إشعارات النظام'}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (platform !== 'Web') {
                          void nativeRequest('notifications.test')
                            .then(() => pushToast({ message: `تم إرسال إشعار تجريبي إلى نظام ${platform}.`, tone: 'success' }))
                            .catch((err: Error) => pushToast({ message: err.message || 'تعذر إرسال الإشعار التجريبي', tone: 'error', undoLabel: 'إعداد الإشعارات', onUndo: openNotificationGuide }));
                        } else if (window.top !== window) {
                          pushToast({ message: 'إشعار تجريبي داخل التطبيق (نسخة Apps Script تعرض التنبيهات داخل الصفحة).', tone: 'info' });
                        } else {
                          void sendWebNotification('إشعار تجريبي من HZ Life OS', 'test')
                            .then(() => pushToast({ message: 'تم إرسال إشعار تجريبي إلى المتصفح.', tone: 'success' }))
                            .catch((err: Error) => pushToast({ message: err.message || 'اسمح بإشعارات المتصفح أولًا.', tone: 'error', undoLabel: 'إعداد الإشعارات', onUndo: openNotificationGuide }));
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-slate-700 dark:text-slate-200 font-medium"
                    >
                      إشعار تجريبي
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        openNotificationGuide();
                      }}
                      className="mr-auto text-sky-600 dark:text-sky-400 font-medium hover:underline shrink-0"
                    >
                      إعداد الإشعارات
                    </button>
                  </div>
                </div>
              )}

              {platform === 'Linux' && (
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-subtle flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Command className="w-4 h-4 text-sky-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        خلفية Linux System Tray
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {settings.linuxTrayEnabled
                          ? 'مستمر في الخلفية حتى بعد إغلاق النافذة'
                          : 'متوقف — ستتوقف التنبيهات عند إغلاق التطبيق'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ linuxTrayEnabled: !settings.linuxTrayEnabled })}
                    className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                  >
                    {settings.linuxTrayEnabled ? 'إيقاف' : 'تفعيل'}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5 flex-1">
              {notifications.filter((n) => n.status !== 'done').length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {uiText(lang, 'noPendingNotifications')}
                </div>
              ) : (
                notifications
                  .filter((n) => n.status !== 'done')
                  .map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-surface dark:bg-subtle space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                          {n.title}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {n.timeLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {n.sensitive && settings.privacyHidden
                          ? 'تفاصيل التنبيه المالي مخفية لحماية الخصوصية (افتح الماليات للعرض).'
                          : n.body}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            navigateToApp(n.sourceApp, { focusItemId: n.sourceId });
                            setNotificationsOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium"
                        >
                          فتح المصدر
                        </button>
                        <button
                          type="button"
                          onClick={() => snoozeNotification(n.id, 'بعد ساعة')}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-slate-700 dark:text-slate-300"
                        >
                          تأجيل ساعة
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissNotification(n.id)}
                          className="mr-auto text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          تمت القراءة
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Modal (?) — desktop only */}
      {shortcutsOpen && platform !== 'Android' && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lang === 'en' ? 'Keyboard Shortcuts' : 'اختصارات لوحة المفاتيح'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">{lang === 'en' ? 'Keyboard Shortcuts' : 'اختصارات الكمبيوتر'}</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label={lang === 'en' ? 'Close shortcuts' : 'إغلاق الاختصارات'}
                className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-sm">
              {(lang === 'en'
                ? [
                    ['Ctrl / Cmd + K', 'Open global search & switch apps'],
                    ['Ctrl / Cmd + N', 'Quick add (task or inbox note)'],
                    ['Enter', 'Save task immediately in Quick Add'],
                    ['?', 'Show or hide keyboard shortcuts'],
                    ['Esc', 'Close any open modal or detail panel'],
                  ]
                : [
                    ['Ctrl / Cmd + K', 'فتح البحث العام والانتقال بين التطبيقات'],
                    ['Ctrl / Cmd + N', 'إضافة سريعة (مهمة أو فكرة للوارد)'],
                    ['Enter', 'تسجيل المهمة فورًا داخل حقل الإضافة السريعة'],
                    ['?', 'عرض أو إخفاء نافذة الاختصارات'],
                    ['Esc', 'إغلاق أي نافذة أو لوحة تفاصيل مفتوحة'],
                  ]
              ).map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between gap-3 py-2 border-b border-slate-200/70 dark:border-slate-800 last:border-0"
                >
                  <span className="text-slate-700 dark:text-slate-300">{desc}</span>
                  <kbd
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-muted dark:bg-strong border border-slate-300 dark:border-slate-700 font-mono text-xs shrink-0"
                  >
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Undo / Feedback Toasts */}
      <div
        aria-live="polite"
        className="fixed left-4 bottom-20 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 dark:bg-raised text-white border border-slate-700/80 shadow-lg text-sm"
          >
            <span className="leading-snug">{t.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {t.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    t.onUndo?.();
                    dismissToast(t.id);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 text-xs font-semibold"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{t.undoLabel ?? 'تراجع'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="إغلاق الإشعار"
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GlobalSearchModal({
  lang,
  onClose,
  tasks,
  notes,
  books,
  paraItems,
  people,
  onNavigate,
}: {
  lang: 'ar' | 'en';
  onClose: () => void;
  tasks: ReturnType<typeof useLifeOS>['tasks'];
  notes: ReturnType<typeof useLifeOS>['notes'];
  books: ReturnType<typeof useLifeOS>['books'];
  paraItems: ReturnType<typeof useLifeOS>['paraItems'];
  people: ReturnType<typeof useLifeOS>['people'];
  onNavigate: ReturnType<typeof useLifeOS>['navigateToApp'];
}) {
  const [q, setQ] = useState('');
  const en = lang === 'en';

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out: { id: string; title: string; subtitle: string; app: AppId; itemId?: string }[] = [];

    for (const app of APP_REGISTRY) {
      if (!term || app.nameAr.toLowerCase().includes(term) || app.nameEn.toLowerCase().includes(term)) {
        out.push({
          id: `app-${app.id}`,
          title: appFullTitle(app, lang),
          subtitle: en ? `App · ${app.nameAr}` : `تطبيق · ${app.nameEn}`,
          app: app.id,
        });
      }
    }

    if (term) {
      for (const t of tasks.filter((x) => !x.deletedAt)) {
        if (t.title.toLowerCase().includes(term) || t.tags.some((tg) => tg.toLowerCase().includes(term))) {
          out.push({ id: t.id, title: t.title, subtitle: en ? 'Task' : 'مهمة', app: 'tasks', itemId: t.id });
        }
      }
      for (const p of paraItems) {
        if (p.title.toLowerCase().includes(term)) {
          out.push({ id: p.id, title: p.title, subtitle: `PARA · ${p.kind}`, app: 'para', itemId: p.id });
        }
      }
      for (const b of books) {
        if (b.title.toLowerCase().includes(term) || b.author.toLowerCase().includes(term) || b.isbn.includes(term)) {
          out.push({ id: b.id, title: b.title, subtitle: `${en ? 'Book' : 'كتاب'} · ${b.author}`, app: 'library', itemId: b.id });
        }
      }
      for (const n of notes.filter((x) => !x.deletedAt)) {
        if (n.title.toLowerCase().includes(term) || n.content.toLowerCase().includes(term)) {
          out.push({ id: n.id, title: n.title, subtitle: `${en ? 'Note' : 'ملاحظة'} · ${n.category}`, app: 'knowledge', itemId: n.id });
        }
      }
      for (const per of people) {
        if (per.name.toLowerCase().includes(term)) {
          out.push({ id: per.id, title: per.name, subtitle: `${en ? 'Person' : 'علاقات'} · ${per.relation}`, app: 'relationships', itemId: per.id });
        }
      }
    }

    return out.slice(0, 12);
  }, [q, tasks, notes, books, paraItems, people, lang, en]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center pt-16 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={en ? 'Global Search' : 'البحث العام في HZ Life OS'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={en ? 'Search tasks, books, notes, PARA, people or open an app...' : 'ابحث في المهام، الكتب، الملاحظات، PARA، الأشخاص أو افتح تطبيقًا...'}
            className="flex-1 bg-transparent text-sm outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? 'Close search' : 'إغلاق البحث'}
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {en ? `No results matching "${q}"` : `لا توجد نتائج مطابقة لـ «${q}»`}
              </div>
              <p className="text-xs text-slate-500">
                {en ? 'Try searching for a book, project, tag, or app.' : 'جرّب البحث باسم كتاب، مشروع، وسم، أو تطبيق.'}
              </p>
            </div>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onNavigate(r.app, { focusItemId: r.itemId });
                  onClose();
                }}
                className={`w-full ${en ? 'text-left' : 'text-right'} px-3 py-2.5 rounded-xl hover:bg-muted dark:hover:bg-strong/80 flex items-center justify-between gap-3 transition-colors`}
              >
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{r.title}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{r.subtitle}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function GlobalQuickAddModal({
  lang,
  onClose,
  onAddTask,
  onAddCapture,
  onOpenInbox,
  onStartFocus,
}: {
  lang: 'ar' | 'en';
  onClose: () => void;
  onAddTask: (task: Partial<TaskItem> & { title: string }) => void;
  onAddCapture: (text: string) => void;
  onOpenInbox: () => void;
  onStartFocus: () => void;
}) {
  const en = lang === 'en';
  const [mode, setMode] = useState<'task' | 'capture'>('task');
  const [text, setText] = useState('');
  const [dueDate, setDueDate] = useState(todayIso);
  const [duration, setDuration] = useState('60');
  const [reminders, setReminders] = useState(() => reminderDraft([]));
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = mode === 'task' ? validateTaskTitle(text) : !text.trim() ? 'اكتب الملاحظة أولًا.' : null;
    if (err) {
      setError(err);
      return;
    }
    if (mode === 'task') {
      const minutes = parseTaskDuration(duration);
      const planned = finishReminders(reminders);
      if (minutes === undefined) { setError('اكتب مدة من دقيقة واحدة إلى ٤٨٠ دقيقة.'); return; }
      if (!planned) { setError('كمّل التذكير المخصص.'); return; }
      if (planned.length && !dueDate) { setError('حدّد موعد الاستحقاق عشان يتحدد وقت التذكير.'); return; }
      onAddTask({ title: text, dueDate: dueDate || undefined, durationMinutes: minutes, reminders: planned, subtasks });
    } else {
      onAddCapture(text);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="إضافة سريعة"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[86dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-muted">
            <button
              type="button"
              onClick={() => setMode('task')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                mode === 'task' ? 'bg-surface dark:bg-sky-600 text-sky-700 dark:text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {en ? 'Quick Task' : 'مهمة سريعة'}
            </button>
            <button
              type="button"
              onClick={() => setMode('capture')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                mode === 'capture' ? 'bg-surface dark:bg-violet-600 text-violet-700 dark:text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {en ? 'Quick Note' : 'ملاحظة سريعة'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? 'Close quick add' : 'إغلاق الإضافة السريعة'}
            className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label htmlFor="quick-add-input" className="sr-only">
            {en ? 'Title' : 'العنوان'}
          </label>
          {mode === 'task' ? <input
            key="task" id="quick-add-input" autoFocus value={text}
            onChange={event => { setText(event.target.value); setError(null); }}
            placeholder={en ? 'Task title' : 'عنوان المهمة'} className="w-full px-3.5 py-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
          /> : <textarea
            key="capture" id="quick-add-input" autoFocus value={text} rows={4}
            onChange={event => { setText(event.target.value); setError(null); }}
            placeholder={en ? 'Write an idea or paste a link' : 'اكتب فكرة أو الصق رابطًا'} className="w-full px-3.5 py-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
          />}
          {error && <p className="text-xs text-rose-500 mt-1.5">{error}</p>}
        </div>

        {mode === 'task' && <div className="space-y-3">
          <TaskDurationField value={duration} change={setDuration} />
          <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">{en ? 'Due Date' : 'تاريخ الاستحقاق'}
            <DateField aria-label={en ? 'Due Date' : 'تاريخ الاستحقاق'} value={dueDate} onValueChange={setDueDate}
              className="rounded-lg border border-slate-500/30 bg-inset px-2 py-2" />
          </label>
          <TaskReminderFields rows={reminders} change={setReminders} />
          <TaskSubtaskFields subtasks={subtasks} change={setSubtasks} />
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {mode === 'capture' && (
            <button type="button" onClick={onOpenInbox} className="text-xs text-sky-600 dark:text-sky-400 underline">{en ? 'Open Inbox' : 'افتح صندوق الوارد'}</button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartFocus();
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-muted dark:hover:bg-strong"
            >
              {en ? 'Start Quick Focus' : 'بدء تركيز سريع'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              {mode === 'task' ? (en ? 'Add Task' : 'إضافة المهمة') : (en ? 'Save Note' : 'حفظ الملاحظة')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
