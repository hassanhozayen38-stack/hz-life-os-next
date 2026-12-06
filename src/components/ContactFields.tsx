import { useMemo, useState } from 'react';
import { Check, Link2, Plus, Search, Trash2, Unlink } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import type { ContactEmail, ContactPhone, PersonItem } from '../types/lifeos';
import { contactCategories, contactDraft, dedupeEmails, dedupePhones, emailLabels, normalizeNameKey, normalizePhoneKey, phoneLabels, type ContactDraft } from '../utils/contacts';
import type { GoogleContactEntry } from '../vault/googleContacts';
import { localImage } from '../vault/image';
import { DateField } from './DateTimePicker';
import { ThemedSelect } from './Picker';

const field = 'block w-full mt-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-inset px-3 py-2';
const compactField = 'rounded-xl border border-slate-300 dark:border-slate-700 bg-inset px-2.5 py-2 text-sm';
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
  const { googleContacts } = useLifeOS();
  const { draft, setDraft, photoBusy, setPhotoBusy } = form;
  const [contactQuery, setContactQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const change = <K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) => setDraft(previous => ({ ...previous, [key]: value }));

  const linkedGoogle = useMemo(
    () => googleContacts.contacts.find(item => item.resourceName === draft.googleContactResourceName),
    [googleContacts.contacts, draft.googleContactResourceName],
  );

  const filteredGoogle = useMemo(() => {
    const raw = contactQuery.trim();
    if (!raw) return googleContacts.contacts.slice(0, 20);
    const nameKey = normalizeNameKey(raw);
    const phoneKey = normalizePhoneKey(raw);
    const lower = raw.toLowerCase();
    return googleContacts.contacts.filter(item =>
      (nameKey && normalizeNameKey(item.name).includes(nameKey)) ||
      (phoneKey.length >= 3 && item.phones.some(entry => normalizePhoneKey(entry.value).includes(phoneKey))) ||
      item.emails.some(entry => entry.value.toLowerCase().includes(lower)),
    ).slice(0, 20);
  }, [contactQuery, googleContacts.contacts]);

  function applyGoogleContact(gc: GoogleContactEntry) {
    setDraft(previous => {
      const mergedPhones = dedupePhones([...gc.phones, ...previous.phones]);
      const mergedEmails = dedupeEmails([...gc.emails, ...previous.emails]);
      return {
        ...previous,
        name: previous.name.trim() || gc.name,
        phones: mergedPhones.length ? mergedPhones.map(item => ({ value: item.value, label: item.label ?? 'جوال' })) : [{ value: '', label: 'جوال' }],
        emails: mergedEmails.length ? mergedEmails.map(item => ({ value: item.value, label: item.label ?? 'شخصي' })) : [{ value: '', label: 'شخصي' }],
        day: previous.day || gc.birthday?.slice(3) || '',
        month: previous.month || gc.birthday?.slice(0, 2) || '',
        year: previous.year || gc.birthYear?.toString() || '',
        googleContactResourceName: gc.resourceName,
        syncToGoogleContacts: true,
      };
    });
    setPickerOpen(false);
    setContactQuery('');
  }

  function updatePhone(index: number, patch: Partial<ContactPhone>) {
    change('phones', draft.phones.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  function removePhone(index: number) {
    const next = draft.phones.filter((_, rowIndex) => rowIndex !== index);
    change('phones', next.length ? next : [{ value: '', label: 'جوال' }]);
  }

  function updateEmail(index: number, patch: Partial<ContactEmail>) {
    change('emails', draft.emails.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  function removeEmail(index: number) {
    const next = draft.emails.filter((_, rowIndex) => rowIndex !== index);
    change('emails', next.length ? next : [{ value: '', label: 'شخصي' }]);
  }

  return <div className="space-y-3">
    {(googleContacts.status === 'synced' || googleContacts.contacts.length > 0 || draft.googleContactResourceName) && (
      <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
            <Link2 className="size-4 shrink-0" />
            <span>
              {draft.googleContactResourceName
                ? `مرتبط بـ Google Contacts${linkedGoogle ? `: ${linkedGoogle.name}` : ''}`
                : 'ربط مع Google Contacts'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {googleContacts.contacts.length > 0 && (
              <button
                type="button"
                className="rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300 border border-slate-300/70 dark:border-slate-700"
                onClick={() => setPickerOpen(value => !value)}
              >
                {draft.googleContactResourceName ? 'تغيير جهة الاتصال' : 'اختيار من Google'}
              </button>
            )}
            {draft.googleContactResourceName && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                onClick={() => change('googleContactResourceName', undefined)}
              >
                <Unlink className="size-3.5" />فك الربط
              </button>
            )}
          </div>
        </div>

        {pickerOpen && googleContacts.contacts.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="relative">
              <Search className="pointer-events-none absolute right-2.5 top-2.5 size-3.5 text-slate-400" />
              <input
                type="search"
                value={contactQuery}
                onChange={event => setContactQuery(event.target.value)}
                placeholder="ابحث بالاسم أو رقم الهاتف أو البريد في Google Contacts..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-surface py-1.5 pr-8 pl-2.5 text-xs"
              />
            </div>
            <div className="max-h-40 space-y-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-surface p-1">
              {filteredGoogle.length === 0 ? (
                <p className="p-2 text-center text-slate-500">لا توجد نتائج مطابقة.</p>
              ) : filteredGoogle.map(item => (
                <button
                  key={item.resourceName}
                  type="button"
                  onClick={() => applyGoogleContact(item)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-right hover:bg-subtle"
                >
                  <span className="font-semibold truncate">{item.name}</span>
                  <bdi className="text-[11px] text-slate-500 truncate">{item.phones[0]?.value || item.emails[0]?.value || ''}</bdi>
                </button>
              ))}
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={draft.syncToGoogleContacts}
            onChange={event => change('syncToGoogleContacts', event.target.checked)}
          />
          <span>{draft.googleContactResourceName ? 'تحديث بيانات جهة الاتصال على Google Contacts عند الحفظ' : 'إنشاء وحفظ جهة الاتصال على Google Contacts إذا لم تكن موجودة'}</span>
        </label>
      </div>
    )}

    <label className="block text-sm">الاسم
      <input autoFocus={autofocus} required className={field} value={draft.name} maxLength={120}
        onChange={event => change('name', event.target.value)} />
    </label>

    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold">أرقام الهاتف</legend>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-lg bg-raised px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300"
          onClick={() => change('phones', [...draft.phones, { value: '', label: 'عمل' }])}
        >
          <Plus className="size-3.5" />إضافة رقم آخر
        </button>
      </div>
      <div className="space-y-2">
        {draft.phones.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              aria-label={`رقم الهاتف ${index + 1}`}
              className={`${compactField} flex-1 min-w-0`}
              dir="ltr"
              type="tel"
              maxLength={40}
              placeholder="+20 10..."
              value={row.value}
              onChange={event => updatePhone(index, { value: event.target.value })}
            />
            <ThemedSelect
              aria-label={`تصنيف رقم الهاتف ${index + 1}`}
              className={`${compactField} w-24 shrink-0`}
              value={row.label ?? 'جوال'}
              onValueChange={value => updatePhone(index, { label: value })}
            >
              {phoneLabels.map(label => <option key={label} value={label}>{label}</option>)}
            </ThemedSelect>
            {draft.phones.length > 1 && (
              <button
                type="button"
                aria-label={`حذف رقم الهاتف ${index + 1}`}
                onClick={() => removePhone(index)}
                className="grid size-9 shrink-0 place-items-center rounded-xl text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </fieldset>

    <fieldset className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-semibold">البريد الإلكتروني</legend>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-lg bg-raised px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300"
          onClick={() => change('emails', [...draft.emails, { value: '', label: 'عمل' }])}
        >
          <Plus className="size-3.5" />إضافة بريد آخر
        </button>
      </div>
      <div className="space-y-2">
        {draft.emails.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              aria-label={`البريد الإلكتروني ${index + 1}`}
              className={`${compactField} flex-1 min-w-0`}
              dir="ltr"
              type="email"
              maxLength={254}
              placeholder="name@example.com"
              value={row.value}
              onChange={event => updateEmail(index, { value: event.target.value })}
            />
            <ThemedSelect
              aria-label={`تصنيف البريد الإلكتروني ${index + 1}`}
              className={`${compactField} w-24 shrink-0`}
              value={row.label ?? 'شخصي'}
              onValueChange={value => updateEmail(index, { label: value })}
            >
              {emailLabels.map(label => <option key={label} value={label}>{label}</option>)}
            </ThemedSelect>
            {draft.emails.length > 1 && (
              <button
                type="button"
                aria-label={`حذف البريد الإلكتروني ${index + 1}`}
                onClick={() => removeEmail(index)}
                className="grid size-9 shrink-0 place-items-center rounded-xl text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </fieldset>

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
      <summary className="cursor-pointer text-sm font-semibold">الصورة وتاريخ الميلاد</summary>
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
      <fieldset className="grid grid-cols-3 gap-2 text-sm">
        <legend className="mb-1 font-semibold">تاريخ الميلاد</legend>
        <label>اليوم<input className={field} value={draft.day} inputMode="numeric" maxLength={2} onChange={event => change('day', event.target.value)} /></label>
        <label>الشهر<input className={field} value={draft.month} inputMode="numeric" maxLength={2} onChange={event => change('month', event.target.value)} /></label>
        <label>السنة (اختياري)<input className={field} value={draft.year} inputMode="numeric" maxLength={4} onChange={event => change('year', event.target.value)} /></label>
      </fieldset>
      {(draft.day || draft.month) && <p className="text-xs text-slate-500">التذكير السنوي في Google Calendar الساعة ٩ صباحًا.</p>}
    </details>

    <fieldset className="space-y-2 rounded-xl bg-subtle p-3">
      <legend className="px-1 text-sm font-semibold">خطة التواصل (اختياري)</legend>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.followUp}
        onChange={event => change('followUp', event.target.checked)} />تفعيل تذكير متابعة دورية لهذا الشخص</label>
      {draft.followUp && <div className="grid grid-cols-2 gap-2 text-sm">
        <label>المتابعة القادمة<DateField aria-label="موعد المتابعة القادمة" required className={field} value={draft.nextDate}
          onValueChange={value => change('nextDate', value)} /></label>
        <label>التكرار بالأيام<input className={field} inputMode="numeric" maxLength={3} value={draft.interval}
          onChange={event => change('interval', event.target.value)} /></label>
      </div>}
    </fieldset>
  </div>;
}
