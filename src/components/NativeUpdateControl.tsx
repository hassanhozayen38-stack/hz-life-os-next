import { Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLifeOS } from '../store/LifeOSContext';
import { nativeUpdate, type NativeRelease, type UpdatePlatform } from '../vault/nativeGoogle';
import { nativeRequest, platform } from '../vault/platform';
import { classifySyncError } from '../vault/syncErrors';

const target: UpdatePlatform | undefined = platform === 'Android' ? 'android'
  : platform === 'Linux' ? 'linux' : platform === 'Windows' ? 'windows' : undefined;
type InstallState = 'idle' | 'installing' | 'permission' | 'confirmation' | 'restarting' | 'failed';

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
  }, [account, settings]);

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
    setStatus('أكمل الموافقة بحساب Google في المتصفح ثم عُد للتطبيق…');
    try {
      const ok = await connectAccount();
      if (ok) {
        setNeedsRelink(false);
        setStatus('تم تجديد الربط. جارٍ فحص التحديثات…');
        pushToast({ message: 'تم تجديد ربط حساب Google بنجاح.', tone: 'success' });
        await check(true);
      } else {
        setStatus('تفويض Google لم يكتمل. تقدر تحاول تاني.');
      }
    } catch (error) {
      setStatus((error as Error).message || 'تعذر تجديد ربط حساب Google.');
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

  async function install() {
    if (!target || !account || !release || installing || systemInstall) return;
    setInstalling(true);
    setStatus('جارٍ تنزيل التحديث والتحقق منه…');
    try {
      const { update } = await nativeUpdate(account, target, installed, release.version);
      if (!update?.url) {
        setRelease(null);
        throw new Error('افحص التحديثات مرة تانية.');
      }
      const { state } = await nativeRequest<{ state: InstallState }>('updates.install', update);
      setSystemInstall(state === 'installing' || state === 'confirmation' || state === 'restarting');
      if (state === 'failed') setStatus('التثبيت لم يكتمل. تقدر تحاول تاني.');
      if (state === 'permission') setStatus('اسمح بالتثبيت من HZ Life OS في إعدادات أندرويد، وبعدها اضغط تثبيت التحديث تاني.');
      if (state === 'confirmation') setStatus('كمّل التثبيت من نافذة أندرويد.');
      if (state === 'restarting') setStatus('جارٍ إعادة تشغيل التطبيق بالإصدار الجديد…');
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setInstalling(false);
    }
  }

  useEffect(() => {
    if (target !== 'android' || !release) return;
    const refresh = () => {
      void nativeRequest<{ state: InstallState }>('updates.status').then(({ state }) => {
        setSystemInstall(state === 'installing' || state === 'confirmation');
        if (state === 'confirmation') setStatus('كمّل التثبيت من نافذة أندرويد.');
        if (state === 'failed') setStatus('التثبيت لم يكتمل. تقدر تحاول تاني.');
      }).catch(() => {});
    };
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [release]);

  if (!target || (!settings && !release)) return null;
  return <section aria-label={en ? 'App Updates' : 'تحديث التطبيق'} className="mb-4 rounded-2xl border border-border bg-surface p-4">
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
        {needsRelink && account && <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-2 text-white disabled:opacity-60" disabled={relinking} onClick={() => void handleRelink()}>
          {relinking ? (en ? 'Renewing…' : 'جارٍ التجديد…') : (en ? 'Reconnect Google' : 'تجديد ربط Google')}
        </button>}
        {release && <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-3 py-2 text-white disabled:opacity-60" disabled={installing || systemInstall} onClick={() => void install()}>
          <Download size={17} /> {installing || systemInstall ? (en ? 'Updating…' : 'جارٍ التحديث…') : (en ? 'Download & Install Update' : 'تنزيل وتثبيت التحديث')}
        </button>}
        {settings && account && <button type="button" className="inline-flex items-center gap-2 rounded-xl bg-muted px-3 py-2 disabled:opacity-60" disabled={checking || installing || systemInstall || relinking} onClick={() => void check(true)}>
          <RefreshCw size={17} /> {en ? 'Check for Updates' : 'فحص التحديثات'}
        </button>}
      </div>
    </div>
    <p role="status" className="text-sm opacity-80">
      {status || (settings && !account ? (en ? 'Sign in with Google to download private GitHub updates.' : 'سجّل الدخول بحساب Google لتنزيل تحديثات GitHub الخاصة.') : '')}
    </p>
  </section>;
}
