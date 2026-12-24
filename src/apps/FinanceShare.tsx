import { useEffect, useState } from 'react';
import { Copy, Link2, X } from 'lucide-react';
import { APP_REGISTRY } from '../data/appRegistry';
import { DynamicIcon } from '../components/BrandMark';
import type { AppId } from '../types/lifeos';

const button = 'rounded-xl px-3.5 py-2 text-sm font-semibold bg-muted hover:bg-raised disabled:opacity-50';
export const primary = 'rounded-xl px-3.5 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-600 disabled:opacity-50';
export const field = 'w-full px-3.5 py-2.5 rounded-xl bg-inset border border-slate-500/35';
const DEFAULT_CLOUD_URL = 'https://hz-life-os-992900006219.us-central1.run.app';
const cloud = ((import.meta.env.VITE_GOOGLE_BROKER_URL as string | undefined)?.trim() || DEFAULT_CLOUD_URL).replace(/\/$/, '');
export const shareApps = APP_REGISTRY.filter(app => app.id !== 'home' && app.id !== 'settings');
type ShareInfo = { url: string; expires: number; apps?: AppId[] };

export class ShareError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function shareRequest<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin', signal,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new ShareError(result.error ?? 'تعذّر الاتصال بخدمة المشاركة.', response.status);
  return result;
}

export function FinanceShareDialog({ close }: { close: () => void }) {
  const [link, setLink] = useState<ShareInfo>();
  const [password, setPassword] = useState('');
  const [working, setWorking] = useState(Boolean(window.hzGoogle?.cloud));
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState('');
  const [replace, setReplace] = useState(false);
  const [selected, setSelected] = useState<AppId[]>(['finances']);

  useEffect(() => {
    if (!window.hzGoogle?.cloud) return;
    const abort = new AbortController();
    void shareRequest<{ share: ShareInfo | null }>('/web/finance-share', { action: 'status' }, abort.signal)
      .then(({ share }) => {
        setLink(share ?? undefined);
        setSelected(share?.apps ?? ['finances']);
        setLoaded(true);
      })
      .catch(error => { if (!abort.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!abort.signal.aborted) setWorking(false); });
    return () => abort.abort();
  }, []);

  const change = async (action: 'create' | 'revoke' | 'update') => {
    setWorking(true); setMessage('');
    try {
      const result = await shareRequest<{ share: ShareInfo | null }>('/web/finance-share', {
        action, ...(action === 'create' ? { password, apps: selected } : action === 'update' ? { apps: selected, url: link?.url } : {}),
      });
      setLink(result.share ?? undefined); setPassword(''); setReplace(false);
      setSelected(result.share?.apps ?? ['finances']);
      setMessage(action === 'update' ? 'تم تحديث التطبيقات على نفس الرابط.' :
        result.share ? 'الرابط جاهز. ابعت كلمة السر بشكل منفصل.' : 'تم إيقاف الرابط وجلسات المشاهدة.');
    } catch (error) { setMessage((error as Error).message); }
    finally { setWorking(false); }
  };

  const dirty = selected.length !== link?.apps?.length || selected.some(app => !link?.apps?.includes(app));
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 backdrop-blur-sm p-4">
    <section role="dialog" aria-modal="true" aria-label="مشاركة مساحة HZ Life OS" className="w-full max-w-lg max-h-full overflow-y-auto rounded-3xl p-5 space-y-4 bg-surface border border-slate-500/25 shadow-2xl">
      <div className="flex justify-between items-center"><h2 className="flex gap-2 items-center font-bold"><Link2 className="size-5 text-sky-500" /> رابط مشاهدة التطبيقات</h2>
        <button className={button} type="button" aria-label="إغلاق" onClick={close}><X className="size-4" /></button></div>
      <p className="text-sm text-slate-500">أي شخص معاه الرابط وكلمة السر يقدر يشوف البيانات المتزامنة للتطبيقات اللي تختارها. تقدر تغيّر الاختيار في أي وقت على نفس الرابط.</p>
      {!window.hzGoogle?.cloud
        ? cloud && <a href={cloud + '/?app=settings&share=1'} target="_blank" rel="noreferrer" className={primary + ' inline-block'}>إدارة المشاركة على Cloud Run</a>
        : <>
          {link && <div className="space-y-2">
            <label className="block text-xs">الرابط الحالي<input className={field + ' mt-1'} dir="ltr" readOnly value={link.url} /></label>
            <p className="text-xs text-slate-500">صالح حتى {new Date(link.expires).toLocaleString('ar-EG')}</p>
            <div className="flex gap-2 flex-wrap">
              <button className={button} type="button" onClick={() => void navigator.clipboard.writeText(link.url).then(() => setMessage('تم نسخ الرابط.')).catch(() => setMessage('انسخ الرابط من الخانة.'))}><Copy className="size-4 inline me-1" /> نسخ الرابط</button>
              <button className={button} type="button" onClick={() => { setReplace(!replace); setPassword(''); }}> {replace ? 'إلغاء الاستبدال' : 'استبدال الرابط'}</button>
              <button className={button + ' text-rose-500'} type="button" disabled={working} onClick={() => void change('revoke')}>إيقاف المشاركة</button>
            </div>
          </div>}
          {loaded && <fieldset className="space-y-2" disabled={working}>
            <legend className="font-semibold text-sm">التطبيقات الظاهرة للمشاهد</legend>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-sky-600" checked={selected.length === shareApps.length}
              onChange={event => setSelected(event.target.checked ? shareApps.map(app => app.id) : [])} /> كل التطبيقات</label>
            <div className="grid grid-cols-2 gap-2">
              {shareApps.map(app => <label key={app.id} className="flex min-w-0 gap-2 items-center rounded-xl bg-muted p-2 text-xs">
                <input type="checkbox" className="accent-sky-600" checked={selected.includes(app.id)} onChange={event =>
                  setSelected(previous => event.target.checked ? [...previous, app.id] : previous.filter(id => id !== app.id))} />
                <span className="shrink-0" style={{ color: app.accent }}><DynamicIcon name={app.iconName} className="size-4" /></span> {app.nameAr}
              </label>)}
            </div>
            {selected.includes('calendar') && <p className="text-xs text-slate-500">مشاركة التقويم تشمل المواعيد الظاهرة من تقويم Google الأساسي.</p>}
          </fieldset>}
          {link && !replace && <button className={primary} disabled={working || !selected.length || !dirty} onClick={() => void change('update')}>حفظ التطبيقات الظاهرة</button>}
          {loaded && (!link || replace) && <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (selected.length) void change('create'); }}>
            {replace && <p className="text-sm text-amber-500">إنشاء رابط جديد هيوقّف الرابط الحالي فورًا.</p>}
            <label className="block text-sm">كلمة سر خاصة بالرابط<input className={field + ' mt-1'} required minLength={12} maxLength={120}
              type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
            <p className="text-xs text-slate-500">١٢ حرفًا على الأقل. استخدم كلمة سر مختلفة عن كلمة سر حساب Google. صلاحية الرابط لحد ٣٠ يوم.</p>
            <button className={primary} disabled={working || !selected.length}> {replace ? 'استبدال الرابط' : 'إنشاء رابط مشاهدة'} </button>
          </form>}
          {working && <p className="text-xs text-slate-500">لحظة واحدة…</p>}
        </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  </div>;
}
