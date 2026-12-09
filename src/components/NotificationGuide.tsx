import { useCallback, useEffect, useState } from 'react';
import { Bell, BatteryCharging, Clock, Check, X } from 'lucide-react';
import { nativeRequest, platform } from '../vault/platform';

const guideKey = 'hz.notifications.setup.v2';
export const openNotificationGuide = () => window.dispatchEvent(new Event('hz-notification-guide'));
export type NotificationStatus = { enabled?: boolean; exact?: boolean; unrestricted?: boolean };

export async function notificationStatus(): Promise<NotificationStatus> {
  if (platform === 'Web') return { enabled: window.top === window && typeof Notification !== 'undefined' && Notification.permission === 'granted' };
  return nativeRequest<NotificationStatus>('notifications.status').catch(() => ({}));
}

export async function taskNotificationHint() {
  if (platform === 'Web' && window.top !== window) return;
  const status = await notificationStatus();
  if (status.enabled === false) return platform === 'Web'
    ? 'التذكير اتحفظ. فعّل إذن الإشعارات من إعدادات المتصفح.'
    : 'التذكير اتحفظ. فعّل إشعارات HZ Life OS من إعدادات الجهاز.';
  if (platform === 'Android' && status.exact === false) return 'التذكير اتحفظ. فعّل إذن المنبّهات الدقيقة عشان يوصلك في معاده.';
}


export function NotificationGuide() {
  const [open, setOpen] = useState(() => !localStorage.getItem(guideKey) && !new URLSearchParams(location.search).has('demo'));
  const [status, setStatus] = useState<NotificationStatus>({});
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    setStatus(await notificationStatus());
  }, []);
  useEffect(() => {
    const show = () => { setMessage(''); setOpen(true); };
    window.addEventListener('hz-notification-guide', show);
    return () => window.removeEventListener('hz-notification-guide', show);
  }, []);
  useEffect(() => {
    if (!open) return;
    void refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 1700);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); clearInterval(interval); };
  }, [open, refresh]);

  const close = () => { localStorage.setItem(guideKey, 'done'); setOpen(false); };
  const act = async (step: string) => {
    setMessage('');
    try {
      if (platform === 'Android' && step !== 'test') await nativeRequest('notifications.open', { step });
      else if (platform !== 'Web') await nativeRequest('notifications.test');
      else if (step === 'notifications' && typeof Notification !== 'undefined' && window.top === window) {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') throw new Error('اسمح بالإشعارات من إعدادات الموقع في المتصفح.');
      } else if (step === 'test') {
        if (window.top !== window) {
          setMessage('نسخة Apps Script تعمل داخل إطار Google، لذلك تظهر التذكيرات كتنبيهات داخل التطبيق أثناء فتحه. لإشعارات النظام استخدم نسخة Cloud Run أو تطبيق الجهاز.');
          await refresh();
          return;
        }
        await sendWebNotification('إشعار تجريبي من HZ Life OS', 'test');
      }
      else throw new Error('المتصفح بيقيّد إذن الإشعارات هنا. افتح نسخة Cloud Run في تبويب مستقل أو استخدم تطبيق الجهاز.');
      if (step === 'test') setMessage('تم إرسال الإشعار التجريبي.');
      await refresh();
    } catch (error) { setMessage((error as Error).message); }
  };

  if (!open) return null;
  return <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/65 p-4">
    <section role="dialog" aria-modal="true" aria-label="إعداد إشعارات HZ Life OS" className="w-full max-w-md max-h-[85dvh] overflow-auto rounded-2xl bg-surface border border-slate-700/55 p-5 space-y-4 shadow-xl">
      <div className="flex justify-between gap-2 items-center"><h2 className="font-bold flex items-center gap-2"><Bell className="size-5 text-sky-500" /> إعداد الإشعارات</h2>
        <button type="button" aria-label="إغلاق" onClick={close} className="p-2 rounded-lg bg-muted"><X className="size-4" /></button></div>
      {platform === 'Android' ? <div className="space-y-2">
        <Step Icon={Bell} title="إذن الإشعارات" detail="اسمح بعرض تذكيرات ومؤقت التركيز." enabled={status.enabled} action={() => act('notifications')} />
        <Step Icon={Clock} title="المنبّهات والتذكيرات" detail="فعّل التنبيهات في وقتها ومؤقت إخفاء رصيد الويدجت." enabled={status.exact} action={() => act('alarms')} />
        <Step Icon={BatteryCharging} title="قيود البطارية" detail="لو التنبيهات بتتأخر، اختَر HZ Life OS واضبط البطارية على «غير مقيّد» إن كان الخيار متاحًا." enabled={status.unrestricted} action={() => act('battery')} />
        <button type="button" onClick={() => void act('app')} className="text-xs underline text-sky-500">فتح معلومات التطبيق وإعدادات الخلفية</button>
      </div> : <div className="space-y-2">
        {platform === 'Web'
          ? <Step Icon={Bell} title="إذن المتصفح" detail="التذكيرات المجدولة تحتاج تبويب التطبيق مفتوح. نسخة Apps Script المضمّنة بتعرض التنبيهات داخل التطبيق." enabled={status.enabled} action={() => act('notifications')} />
          : <p className="text-sm text-slate-500">اسمح بإشعارات HZ Life OS من إعدادات النظام، وسيب نسخة سطح المكتب شغّالة في منطقة الإشعارات لاستقبال التذكيرات.</p>}
      </div>}
      {message && <p role="status" className="text-xs text-slate-500">{message}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => void act('test')} className="px-3 py-2 rounded-lg bg-muted text-xs">إشعار تجريبي</button>
        <button type="button" onClick={close} className="px-3 py-2 rounded-lg bg-sky-600 text-white text-xs">{status.enabled ? 'تم' : 'هظبطها بعدين'}</button>
      </div>
    </section>
  </div>;
}

function Step({ Icon, title, detail, enabled, action }: {
  Icon: typeof Bell; title: string; detail: string; enabled?: boolean; action: () => void;
}) {
  return <button type="button" onClick={action} className="w-full text-start flex items-center gap-3 p-3 rounded-xl bg-subtle">
    <Icon className="size-4 shrink-0 text-sky-500" /><span className="flex-1"><span className="block text-sm font-semibold">{title}</span>
      <span className="block text-xs text-slate-500">{detail}</span></span>
    {enabled && <Check className="size-4 shrink-0 text-emerald-500" aria-label="مفعّل" />}
  </button>;
}

export async function sendWebNotification(title: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') throw new Error('إذن إشعارات المتصفح لسه مقفول.');
  const registration = 'serviceWorker' in navigator && window.top === window
    ? await navigator.serviceWorker.getRegistration().catch(() => undefined) : undefined;
  if (registration?.active) await registration.showNotification(title, { body: 'HZ Life OS', tag, dir: 'rtl' });
  else {
    const notification = new Notification(title, { body: 'HZ Life OS', tag, dir: 'rtl' });
    notification.onclick = () => { window.focus(); notification.close(); };
  }
}
