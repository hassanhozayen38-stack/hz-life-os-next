import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

declare global {
  interface Window {
    hzInstall?: { installed: boolean; request(): Promise<'accepted' | 'dismissed' | 'manual'> };
  }
}

export function InstallAppButton() {
  const [installed, setInstalled] = useState(() => window.hzInstall?.installed ?? false);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    const update = () => { setInstalled(true); setHint(false); };
    window.addEventListener('appinstalled', update);
    return () => window.removeEventListener('appinstalled', update);
  }, []);

  if (installed || !window.hzGoogle?.cloud || !window.hzInstall) return null;
  return <div className="relative">
    <button type="button" aria-label="تثبيت التطبيق" aria-expanded={hint} title="تثبيت التطبيق"
      className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-500/25 bg-surface px-2 text-xs font-semibold text-sky-600 dark:text-sky-300"
      onClick={() => void window.hzInstall?.request().then(outcome => {
        if (outcome === 'accepted') setInstalled(true);
        setHint(previous => outcome === 'manual' && !previous);
      })}>
      <Download className="size-4" aria-hidden="true" /><span className="hidden sm:inline">تثبيت التطبيق</span>
    </button>
    {hint && <p role="status" className="absolute end-0 top-11 w-60 rounded-xl border border-slate-500/25 bg-surface p-3 text-xs leading-relaxed shadow-lg">
      من قائمة المتصفح اختَر «تثبيت التطبيق». على iPhone افتح «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».
    </p>}
  </div>;
}
