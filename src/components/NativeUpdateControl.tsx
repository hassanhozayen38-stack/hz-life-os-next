import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLifeOS } from '../store/LifeOSContext';
import { nativeUpdate, type NativeRelease, type UpdatePlatform } from '../vault/nativeGoogle';
import { nativeRequest, platform } from '../vault/platform';
import { classifySyncError } from '../vault/syncErrors';

const target: UpdatePlatform | undefined = platform === 'Android' ? 'android'
  : platform === 'Linux' ? 'linux' : platform === 'Windows' ? 'windows' : undefined;
type InstallState = 'idle' | 'installing' | 'permission' | 'confirmation' | 'restarting' | 'failed';
interface UpdateProgress {
  state: InstallState;
  phase?: string;
  downloaded?: number;
  total?: number;
  percent?: number;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function NativeUpdateControl({ account, settings = false }: { account?: string; settings?: boolean }) {
  const { connectAccount, pushToast, settings: appSettings } = useLifeOS();
  const en = appSettings.language === 'en';
  const [installed, setInstalled] = useState('');
  const [release, setRelease] = useState<NativeRelease | null>(null);
  const [status, setStatus] = useState('');
  const [needsRelink, setNeedsRelink] = useState(false);
  const [relinking, setRelinking] = useState(false);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [systemInstall, setSystemInstall] = useState(false);
  const [progress, setProgress] = useState<UpdateProgress>({ state: 'idle', phase: 'idle', downloaded: 0, total: 0, percent: 0 });
  const [dismissedVersion, setDismissedVersion] = useState<string>(() => {
    try { return sessionStorage.getItem('hz-dismissed-update-version') || ''; } catch { return ''; }
  });

  const check = useCallback(async (manual: boolean, alive: () => boolean = () => true) => {
    if (!target) return;
    if (manual) {
      setChecking(true);
      setStatus('');
    }
    try {
      const { version } = await nativeRequest<{ version: string }>('updates.info');
      if (alive()) setInstalled(version);
      if (!account) return;
      const result = await nativeUpdate(account, target, version);
      if (alive()) {
        setNeedsRelink(false);
        setRelease(result.update);
        if (manual && !result.update) setStatus(en ? 'You are on the latest available version.' : 'أنت على أحدث إصدار متاح.');
      }
    } catch (error) {
      const classified = classifySyncError(error);
      if (alive() && classified.action === 'relink') {
        setNeedsRelink(true);
        if (manual || settings) setStatus(classified.message);
      } else if (manual && alive()) {
        setStatus(classified.message);
      }
    } finally {
      if (manual && alive()) setChecking(false);
    }
  }, [account, settings, en]);

  useEffect(() => {
    if (!target) return;
    const onRelinked = () => {
      setNeedsRelink(false);
      setStatus('');
      void check(false);
    };
    window.addEventListener('hz-google-relinked', onRelinked);
    return () => window.removeEventListener('hz-google-relinked', onRelinked);
  }, [check]);

  const handleRelink = async () => {
    if (relinking) return;
    setRelinking(true);
    setStatus(en ? 'Complete Google sign-in in your browser, then return to the app…' : 'أكمل الموافقة بحساب Google في المتصفح ثم عُد للتطبيق…');
    try {
      const ok = await connectAccount();
      if (ok) {
        setNeedsRelink(false);
        setStatus(en ? 'Reconnected. Checking for updates…' : 'تم تجديد الربط. جارٍ فحص التحديثات…');
        pushToast({ message: en ? 'Google account reconnected successfully.' : 'تم تجديد ربط حساب Google بنجاح.', tone: 'success' });
        await check(true);
      } else {
        setStatus(en ? 'Google authorization did not complete. Please try again.' : 'تفويض Google لم يكتمل. تقدر تحاول تاني.');
      }
    } catch (error) {
      setStatus((error as Error).message || (en ? 'Could not reconnect Google account.' : 'تعذر تجديد ربط حساب Google.'));
    } finally {
      setRelinking(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!target) return;
    if (settings) {
      void check(false, () => active);
      return () => { active = false; };
    }
    let last = 0;
    const refresh = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine || Date.now() - last < 60 * 60_000) return;
      last = Date.now();
      void check(false, () => active);
    };
    refresh();
    const interval = setInterval(refresh, 60 * 60_000);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [check, settings]);

  const busy = installing || systemInstall;

  useEffect(() => {
    if (!target || !release || !busy) return;
    let alive = true;
    const poll = () => {
      void nativeRequest<UpdateProgress>('updates.status').then((res) => {
        if (!alive || !res) return;
        setProgress(res);
        setSystemInstall(res.state === 'installing' || res.state === 'confirmation' || res.state === 'restarting');
        if (res.phase === 'verifying') {
          setStatus(en ? 'Verifying update package…' : 'جارٍ التحقق من سلامة التحديث…');
        } else if (res.phase === 'installing') {
          setStatus(en ? 'Installing update…' : 'جارٍ تثبيت التحديث…');
        } else if (res.state === 'confirmation') {
          setStatus(en ? 'Confirm the update in the Android system dialog.' : 'كمّل التثبيت من نافذة أندرويد.');
        } else if (res.state === 'restarting') {
          setStatus(en ? 'Restarting with the new version…' : 'جارٍ إعادة تشغيل التطبيق بالإصدار الجديد…');
        } else if (res.state === 'failed') {
          setStatus(en ? 'Installation did not complete. Please try again.' : 'التثبيت لم يكتمل. تقدر تحاول تاني.');
          setInstalling(false);
          setSystemInstall(false);
        }
      }).catch(() => {});
    };
    poll();
    const interval = setInterval(poll, 350);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [release, busy, en]);

  async function install() {
    if (!target || !account || !release || busy) return;
    setInstalling(true);
    setProgress({ state: 'installing', phase: 'downloading', downloaded: 0, total: release.size || 0, percent: 0 });
    setStatus(en ? 'Downloading update…' : 'جارٍ تنزيل التحديث…');
    try {
      const { update } = await nativeUpdate(account, target, installed, release.version);
      if (!update?.url) {
        setRelease(null);
        throw new Error(en ? 'Please check for updates again.' : 'افحص التحديثات مرة تانية.');
      }
      setProgress({ state: 'installing', phase: 'downloading', downloaded: 0, total: update.size || 0, percent: 0 });
      const { state } = await nativeRequest<{ state: InstallState }>('updates.install', update);
      setSystemInstall(state === 'installing' || state === 'confirmation' || state === 'restarting');
      if (state === 'failed') setStatus(en ? 'Installation did not complete. Please try again.' : 'التثبيت لم يكتمل. تقدر تحاول تاني.');
      if (state === 'permission') setStatus(en ? 'Allow installing updates from HZ Life OS in Android settings, then tap Update again.' : 'اسمح بالتثبيت من HZ Life OS في إعدادات أندرويد، وبعدها اضغط تثبيت التحديث تاني.');
      if (state === 'confirmation') {
        setProgress((prev) => ({ ...prev, state: 'confirmation', phase: 'confirmation', percent: 100 }));
        setStatus(en ? 'Confirm the update in the Android system dialog.' : 'كمّل التثبيت من نافذة أندرويد.');
      }
      if (state === 'restarting') {
        setProgress((prev) => ({ ...prev, state: 'restarting', phase: 'restarting', percent: 100 }));
        setStatus(en ? 'Restarting with the new version…' : 'جارٍ إعادة تشغيل التطبيق بالإصدار الجديد…');
      }
    } catch (error) {
      setStatus((error as Error).message);
      setProgress({ state: 'failed', phase: 'failed', downloaded: 0, total: 0, percent: 0 });
    } finally {
      setInstalling(false);
    }
  }

  const dismissModal = () => {
    if (!release || busy) return;
    setDismissedVersion(release.version);
    try { sessionStorage.setItem('hz-dismissed-update-version', release.version); } catch {}
  };

  const renderProgressBar = () => {
    if (!busy && progress.state !== 'confirmation' && progress.state !== 'restarting') return null;
    const total = progress.total || release?.size || 0;
    const downloaded = progress.downloaded || 0;
    const hasBytes = downloaded > 0 && total > 0;
    const pct = progress.state === 'confirmation' || progress.state === 'restarting' || progress.phase === 'verifying' || progress.phase === 'installing'
      ? 100
      : hasBytes
        ? Math.min(100, Math.max(2, progress.percent ?? Math.round((downloaded * 100) / total)))
        : null;

    return (
      <div className="mt-3 space-y-1.5" aria-live="polite">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
          <span>
            {progress.phase === 'verifying'
              ? (en ? 'Verifying package…' : 'جارٍ التحقق من الملف…')
              : progress.phase === 'installing' || progress.state === 'confirmation'
                ? (en ? 'Preparing installer…' : 'جارٍ تجهيز التثبيت…')
                : progress.state === 'restarting'
                  ? (en ? 'Restarting app…' : 'جارٍ إعادة التشغيل…')
                  : (en ? 'Downloading update…' : 'جارٍ تحميل التحديث…')}
          </span>
          <span className="tabular-nums">
            {pct !== null ? `${pct}%` : '…'}
            {hasBytes ? ` · ${formatMb(downloaded)} / ${formatMb(total)} MB` : ''}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          {pct !== null ? (
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 transition-[width] duration-300 ease-out"
              style={{ width: `${pct}%` }}
            />
          ) : (
            <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 animate-pulse" />
          )}
        </div>
      </div>
    );
  };

  if (!target || (!settings && !release)) return null;

  // Centered modal popup in the middle of the screen whenever an update is available
  if (!settings && release) {
    if (dismissedVersion === release.version && !busy) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={en ? 'App Update Available' : 'تحديث جديد متاح للتطبيق'}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      >
        <div className="relative w-full max-w-md rounded-3xl border border-slate-200/80 dark:border-slate-700/80 bg-surface dark:bg-slate-900 p-6 shadow-2xl">
          {!busy && (
            <button
              type="button"
              onClick={dismissModal}
              aria-label={en ? 'Close' : 'إغلاق'}
              className="absolute top-4 end-4 rounded-xl p-1.5 text-slate-400 hover:bg-muted hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              <X size={18} />
            </button>
          )}
          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/25">
              {busy ? <Download size={26} className="animate-bounce" /> : <Sparkles size={26} />}
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {en ? 'App Update Required' : 'يتوفر تحديث جديد للتطبيق'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {en
                ? `HZ Life OS v${release.version} is ready to install${installed ? ` (current: v${installed})` : ''}. Tap below to download and update.`
                : `التطبيق يحتاج للتحديث إلى الإصدار ${release.version}${installed ? ` (الإصدار الحالي: ${installed})` : ''}. اضغط بالأسفل لتحميل التحديث وتثبيته.`}
            </p>
          </div>

          {renderProgressBar()}

          {status && (
            <p role="status" className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
              {status}
            </p>
          )}

          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void install()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-md shadow-sky-600/20 transition-colors"
            >
              <Download size={18} />
              <span>
                {busy
                  ? (en ? 'Downloading Update…' : 'جارٍ تحميل التحديث…')
                  : (en ? 'Update Now' : 'تحديث التطبيق الآن')}
              </span>
            </button>
            {!busy && (
              <button
                type="button"
                onClick={dismissModal}
                className="sm:w-28 rounded-2xl border border-slate-200 dark:border-slate-700 bg-subtle hover:bg-muted px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {en ? 'Later' : 'لاحقًا'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section aria-label={en ? 'App Updates' : 'تحديث التطبيق'} className="mb-4 rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">
            {release
              ? (en ? `HZ Life OS ${release.version} update is available` : `تحديث HZ Life OS ${release.version} متاح`)
              : (en ? 'App Updates' : 'تحديث التطبيق')}
          </p>
          {installed && <p className="text-sm opacity-70">{en ? 'Installed version' : 'الإصدار المثبّت'} <bdi>{installed}</bdi></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {needsRelink && account && (
            <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-2 text-white disabled:opacity-60" disabled={relinking} onClick={() => void handleRelink()}>
              {relinking ? (en ? 'Renewing…' : 'جارٍ التجديد…') : (en ? 'Reconnect Google' : 'تجديد ربط Google')}
            </button>
          )}
          {release && (
            <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 px-3 py-2 text-white disabled:opacity-60" disabled={busy} onClick={() => void install()}>
              <Download size={17} /> {busy ? (en ? 'Downloading…' : 'جارٍ التحميل…') : (en ? 'Download & Install Update' : 'تنزيل وتثبيت التحديث')}
            </button>
          )}
          {settings && account && (
            <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-muted px-3 py-2 disabled:opacity-60" disabled={checking || busy || relinking} onClick={() => void check(true)}>
              <RefreshCw size={17} /> {en ? 'Check for Updates' : 'فحص التحديثات'}
            </button>
          )}
        </div>
      </div>
      {renderProgressBar()}
      <p role="status" className="mt-2 text-sm opacity-80">
        {status || (settings && !account ? (en ? 'Sign in with Google to download private GitHub updates.' : 'سجّل الدخول بحساب Google لتنزيل تحديثات GitHub الخاصة.') : '')}
      </p>
    </section>
  );
}
