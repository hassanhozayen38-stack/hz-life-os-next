import { useState } from 'react';
import { Check } from 'lucide-react';
import type { PersonItem } from '../types/lifeos';
import { contactCategories, contactDraft, type ContactDraft } from '../utils/contacts';
import { localImage } from '../vault/image';
import { DateField } from './DateTimePicker';

const field = 'block w-full mt-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-inset px-3 py-2';
const contactPhoto = (value?: string) => value && /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/u.test(value) ? value : undefined;

export function ContactAvatar({ person }: { person: Pick<PersonItem, 'name' | 'photo' | 'color'> }) {
  const photo = contactPhoto(person.photo);
  return <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl font-bold text-white" style={{ backgroundColor: person.color }}>
    {photo ? <img src={photo} alt="" className="size-full object-cover" />
      : <span aria-hidden="true">{person.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')}</span>}
  </div>;
}

export function useContactForm(existing?: PersonItem, fallback?: { name?: string; phone?: string }) {
  const [draft, setDraft] = useState(() => contactDraft(existing, fallback));
  const [photoBusy, setPhotoBusy] = useState(false);
  return { draft, setDraft, photoBusy, setPhotoBusy };
}

export function ContactFields({ form, existing, autofocus, error }: {
  form: ReturnType<typeof useContactForm>;
  existing?: PersonItem;
  autofocus?: boolean;
  error: (message: string) => void;
}) {
  const { draft, setDraft, photoBusy, setPhotoBusy } = form;
  const change = <K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) => setDraft(previous => ({ ...previous, [key]: value }));

  return <div className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm">الاسم<input autoFocus={autofocus} required className={field} value={draft.name} maxLength={120}
        onChange={event => change('name', event.target.value)} /></label>
      <label className="text-sm">رقم الهاتف<input className={field} dir="ltr" value={draft.phone} type="tel" maxLength={40}
        onChange={event => change('phone', event.target.value)} /></label>
    </div>
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">التصنيفات</legend>
      <div className="flex flex-wrap gap-2">
        {contactCategories.map(category => {
          const selected = draft.relations.includes(category);
          return <label key={category}
            className={`relative inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-sky-500 ${selected ? 'border-sky-500/50 bg-sky-500/12 text-sky-700 dark:text-sky-300' : 'border-slate-300/70 bg-subtle dark:border-slate-700'}`}>
            <input type="checkbox" checked={selected} className="sr-only"
              onChange={() => change('relations', selected ? draft.relations.filter(value => value !== category) : [...draft.relations, category])} />
            {selected && <Check className="size-3.5" aria-hidden="true" />}{category}
          </label>;
        })}
      </div>
    </fieldset>
    <details open={existing ? true : undefined} className="space-y-3 rounded-xl bg-subtle p-3">
      <summary className="cursor-pointer text-sm font-semibold">الصورة والبريد وتاريخ الميلاد</summary>
      <div className="flex flex-wrap items-center gap-2">
        <ContactAvatar person={{ name: draft.name, photo: draft.photo, color: existing?.color ?? '#0EA5E9' }} />
        <label className="cursor-pointer rounded-lg bg-raised px-2 py-1.5 text-xs">
          اختيار صورة
          <input type="file" accept="image/*" className="sr-only" disabled={photoBusy} onChange={async event => {
            const file = event.target.files?.[0];
            if (!file) return;
            setPhotoBusy(true);
            error('');
            try {
              const image = await localImage(file, 256);
              if (image.length > 96_000 || !contactPhoto(image)) throw new Error('اختَر صورة بحجم أصغر.');
              change('photo', image);
            } catch (failure) { error((failure as Error).message || 'تعذّر فتح الصورة.'); }
            finally { setPhotoBusy(false); }
          }} />
        </label>
        {draft.photo && <button type="button" className="text-xs text-rose-500" disabled={photoBusy} onClick={() => change('photo', undefined)}>إزالة الصورة</button>}
      </div>
      <label className="text-sm">البريد الإلكتروني<input className={field} value={draft.email} type="email" maxLength={254} dir="ltr"
        onChange={event => change('email', event.target.value)} /></label>
      <fieldset className="grid grid-cols-3 gap-2 text-sm">
        <legend className="mb-1 font-semibold">تاريخ الميلاد</legend>
        <label>اليوم<input className={field} value={draft.day} inputMode="numeric" maxLength={2} onChange={event => change('day', event.target.value)} /></label>
        <label>الشهر<input className={field} value={draft.month} inputMode="numeric" maxLength={2} onChange={event => change('month', event.target.value)} /></label>
        <label>السنة (اختياري)<input className={field} value={draft.year} inputMode="numeric" maxLength={4} onChange={event => change('year', event.target.value)} /></label>
      </fieldset>
      {(draft.day || draft.month) && <p className="text-xs text-slate-500">التذكير السنوي في Google Calendar الساعة ٩ صباحًا.</p>}
    </details>
    {existing && <fieldset className="space-y-2 rounded-xl bg-subtle p-3">
      <legend className="px-1 text-sm font-semibold">خطة التواصل</legend>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.followUp}
        onChange={event => change('followUp', event.target.checked)} />تفعيل متابعة دورية</label>
      {draft.followUp && <div className="grid grid-cols-2 gap-2 text-sm">
        <label>المتابعة القادمة<DateField aria-label="موعد المتابعة القادمة" required className={field} value={draft.nextDate}
          onValueChange={value => change('nextDate', value)} /></label>
        <label>التكرار بالأيام<input className={field} inputMode="numeric" maxLength={3} value={draft.interval}
          onChange={event => change('interval', event.target.value)} /></label>
      </div>}
    </fieldset>}
  </div>;
}
