import { useEffect, useState } from 'react';
import { Copy, Link2, X } from 'lucide-react';

const button = 'rounded-xl px-3.5 py-2 text-sm font-semibold bg-muted hover:bg-raised disabled:opacity-50';
export const primary = 'rounded-xl px-3.5 py-2 text-sm font-semibold text-white bg-sky-700 hover:bg-sky-600 disabled:opacity-50';
export const field = 'w-full px-3.5 py-2.5 rounded-xl bg-inset border border-slate-500/35';
const cloud = (import.meta.env.VITE_GOOGLE_BROKER_URL as string | undefined)?.replace(/\/$/, '');
type ShareInfo = { url: string; expires: number };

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
  const [message, setMessage] = useState('');
  const [replace, setReplace] = useState(false);

  useEffect(() => {
    if (!window.hzGoogle?.cloud) return;
    const abort = new AbortController();
    void shareRequest<{ share: ShareInfo | null }>('/web/finance-share', { action: 'status' }, abort.signal)
      .then(result => setLink(result.share ?? undefined))
      .catch(error => { if (!abort.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!abort.signal.aborted) setWorking(false); });
    return () => abort.abort();
  }, []);

  const change = async (action: 'create' | 'revoke') => {
    setWorking(true); setMessage('');
    try {
      const result = await shareRequest<{ share: ShareInfo | null }>('/web/finance-share', { action, ...(action === 'create' ? { password } : {}) });
      setLink(result.share ?? undefined); setPassword(''); setReplace(false);
      setMessage(result.share ? 'الرابط جاهز. ابعت كلمة السر بشكل منفصل.' : 'تم إيقاف الرابط وجلسات المشاهدة.');
    } catch (error) { setMessage((error as Error).message); }
    finally { setWorking(false); }
  };

  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/65 backdrop-blur-sm p-4">
    <section role="dialog" aria-modal="true" aria-label="مشاركة الماليات" className="w-full max-w-lg rounded-3xl p-5 space-y-4 bg-surface border border-slate-500/25 shadow-2xl">
      <div className="flex justify-between items-center"><h2 className="flex gap-2 items-center font-bold"><Link2 className="size-5 text-sky-500" /> مشاركة الماليات</h2>
        <button className={button} type="button" aria-label="إغلاق" onClick={close}><X className="size-4" /></button></div>
      <p className="text-sm text-slate-500">أي شخص معاه الرابط وكلمة السر يقدر يشوف الماليات المتزامنة، بما فيها تفاصيل المحافظ والمعاملات والتقارير.</p>
      {!window.hzGoogle?.cloud
        ? cloud && <a href={cloud + '/?app=finances'} target="_blank" rel="noreferrer" className={primary + ' inline-block'}>إدارة المشاركة على Cloud Run</a>
        : <>
          {link && <div className="space-y-2">
            <label className="block text-xs">الرابط الحالي<input className={field + ' mt-1'} dir="ltr" readOnly value={link.url} /></label>
            <p className="text-xs text-slate-500">صالح حتى {new Date(link.expires).toLocaleString('ar-EG')}</p>
            <div className="flex gap-2 flex-wrap">
              <button className={button} type="button" onClick={() => void navigator.clipboard.writeText(link.url).then(() => setMessage('تم نسخ الرابط.')).catch(() => setMessage('انسخ الرابط من الخانة.'))}><Copy className="size-4 inline me-1" /> نسخ الرابط</button>
              {!replace && <button className={button} type="button" onClick={() => setReplace(true)}>استبدال الرابط</button>}
              <button className={button + ' text-rose-500'} type="button" disabled={working} onClick={() => void change('revoke')}>إيقاف المشاركة</button>
            </div>
          </div>}
          {(!link || replace) && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void change('create'); }}>
            {replace && <p className="text-sm text-amber-500">إنشاء رابط جديد هيوقّف الرابط الحالي فورًا.</p>}
            <label className="block text-sm">كلمة سر خاصة بالرابط<input className={field + ' mt-1'} required minLength={12} maxLength={120}
              type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
            <p className="text-xs text-slate-500">١٢ حرفًا على الأقل. استخدم كلمة سر مختلفة عن كلمة سر حساب Google. صلاحية الرابط لحد ٣٠ يوم.</p>
            <button className={primary} disabled={working}> {replace ? 'استبدال الرابط' : 'إنشاء رابط مشاهدة'} </button>
          </form>}
          {working && <p className="text-xs text-slate-500">لحظة واحدة…</p>}
        </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  </div>;
}
