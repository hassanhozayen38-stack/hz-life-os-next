import { useEffect, useMemo, useState } from 'react';
import { Eye, LockKeyhole } from 'lucide-react';
import { FinancesApp } from './FinancesApp';
import { field, primary, ShareError, shareApps, shareRequest } from './FinanceShare';
import { SharedAppView } from './SharedAppView';
import { DynamicIcon } from '../components/BrandMark';
import type { AppId } from '../types/lifeos';
import { LifeOSProvider } from '../store/LifeOSContext';
import { MarkdownVault } from '../vault/vault';
import { encodeRecord, type VaultFile } from '../vault/markdown';

export function FinanceShareViewer() {
  const path = location.pathname;
  const vault = useMemo(() => new MarkdownVault('finance-view', false), []);
  const [state, setState] = useState<'loading' | 'locked' | 'ready' | 'unavailable'>('loading');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  const [updated, setUpdated] = useState<Date>();
  const [apps, setApps] = useState<AppId[]>([]);
  const [selected, setSelected] = useState<AppId>();

  const load = async (signal?: AbortSignal) => {
    try {
      const { files, apps = ['finances'] } = await shareRequest<{ files: VaultFile[]; apps?: AppId[] }>(path + '/snapshot', undefined, signal);
      if (signal?.aborted) return;
      vault.importFiles([...files, encodeRecord('preferences', { id: 'current', value: { privacyHidden: false, theme: 'dark' } })], true);
      setApps(apps);
      setUpdated(new Date()); setMessage(''); setState('ready');
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof ShareError && [401, 404, 410].includes(error.status)) {
        vault.importFiles([], true);
        setApps([]);
        setState(error.status === 401 ? 'locked' : 'unavailable');
        if (error.status !== 401) setMessage(error.message);
      } else {
        setMessage('تعذّر تحديث البيانات. حاول مرة تانية.');
        setState(previous => previous === 'ready' ? previous : 'locked');
      }
    }
  };

  useEffect(() => {
    const abort = new AbortController();
    let syncing = false;
    const refresh = async () => {
      if (syncing || document.visibilityState === 'hidden' && state !== 'loading') return;
      syncing = true;
      try { await load(abort.signal); } finally { syncing = false; }
    };
    if (state === 'loading') void refresh();
    if (state !== 'ready') return () => abort.abort();
    const timer = window.setInterval(refresh, 45_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { abort.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [state, vault, path]);

  const available = shareApps.filter(app => apps.includes(app.id));
  const active = available.find(app => app.id === selected) ?? available[0];
  if (state === 'ready') return <LifeOSProvider demo viewing vault={vault} connectAccount={async () => false}>
    <main className="min-h-screen bg-canvas p-3 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center gap-3 justify-between text-xs p-3 rounded-2xl bg-surface border border-slate-700/40">
          <span className="flex gap-2 items-center font-semibold"><Eye className="size-4 text-sky-500" /> HZ Life OS · مشاهدة فقط</span>
          <span role="status">{message || (updated && 'آخر تحديث ' + updated.toLocaleTimeString('ar-EG'))}</span>
        </div>
        <nav aria-label="التطبيقات المشتركة" className="flex flex-wrap gap-2">
          {available.map(app => <button key={app.id} type="button" aria-pressed={active?.id === app.id}
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm border border-slate-500/25 ${active?.id === app.id ? 'bg-raised font-bold' : 'bg-surface'}`}
            onClick={() => setSelected(app.id)}><span className="shrink-0" style={{ color: app.accent }}><DynamicIcon name={app.iconName} className="size-4" /></span> {app.nameAr}</button>)}
        </nav>
        {active?.id === 'finances' ? <FinancesApp readOnly /> : active && <SharedAppView key={active.id} app={active} vault={vault} />}
      </div>
    </main>
  </LifeOSProvider>;

  return <main className="min-h-screen grid place-items-center p-4 bg-canvas">
    <form className="rounded-3xl border border-slate-700/50 bg-surface p-6 space-y-4 w-full max-w-md" onSubmit={async event => {
      event.preventDefault(); setMessage(''); setWorking(true);
      try {
        await shareRequest(path + '/unlock', { password });
        setPassword('');
        await load();
      } catch (error) { setMessage((error as Error).message); }
      finally { setWorking(false); }
    }}>
      <LockKeyhole className="size-7 text-sky-500" />
      <h1 className="text-xl font-bold">مساحة HZ Life OS المشتركة</h1>
      {state === 'loading' && <p role="status" className="text-sm">جارٍ التحقق من الرابط…</p>}
      {state === 'locked' && <>
        <label className="block text-sm">كلمة سر المشاركة<input type="password" autoComplete="current-password" className={field + ' mt-1'}
          required value={password} onChange={event => setPassword(event.target.value)} /></label>
        <button className={primary} disabled={working}>عرض التطبيقات</button>
      </>}
      {message && <p role="status" className="text-sm text-slate-500">{message}</p>}
    </form>
  </main>;
}
