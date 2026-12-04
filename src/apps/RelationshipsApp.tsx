import { ThemedSelect } from '../components/Picker';
import { DateField } from '../components/DateTimePicker';
import { TrashRecordButton } from '../components/TrashRecordButton';
import { localImage } from '../vault/image';
import { appsScriptWorkspaceUrl } from '../vault/google';
import { parsePersonBirthday } from '../utils/birthdays';
import { wholeNumber } from '../utils/taskReminders';
import React, { useEffect, useState } from 'react';
import { Cake, Calendar, Check, FolderKanban, MessageCircle, Pencil, Plus, Wallet, X } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import type { PersonItem } from '../types/lifeos';
import { shiftIsoDate, TODAY_ISO } from '../utils/lifeOsLogic';

export function RelationshipsApp() {
  const {
    people,
    debts,
    debtProfiles,
    birthdaySync,
    connectAccount,
    logContactToday,
    updatePerson,
    addPerson,
    paraItems,
    tasks,
    focusedItemId,
    clearFocusedItem,
    navigateToApp,
  } = useLifeOS();

  const [selectedId, setSelectedId] = useState<string>(people[0]?.id ?? '');
  const [contactNote, setContactNote] = useState('');
  const [editor, setEditor] = useState<PersonItem | 'new'>();
  const [calendarError, setCalendarError] = useState('');

  useEffect(() => {
    if (focusedItemId && people.some((p) => p.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, people, clearFocusedItem]);

  const selected = people.find((p) => p.id === selectedId) ?? people[0] ?? null;
  const projects = paraItems.filter((p) => p.kind === 'project');
  const financeProfiles = new Set(debtProfiles.filter(profile => profile.personId === selected?.id).map(profile => profile.id));
  const linkedDebts = debts.filter(debt => debt.profileId && financeProfiles.has(debt.profileId));
  const birthdayUrl = appsScriptWorkspaceUrl('connect');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">العلاقات والمتابعات</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            مواعيد المتابعة وأعياد الميلاد تظهر تلقائيًا في التقويم ومركز التنبيهات
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditor('new')}
          className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة شخص</span>
        </button>
      </div>

      {people.some(person => person.birthday || person.birthdayTracked) && <aside className="flex flex-wrap items-center gap-2 rounded-xl bg-surface p-3 text-sm">
        <Cake className="size-4 text-sky-500" />
        <span className="flex-1" role="status">{calendarError || ({
          local: 'أعياد الميلاد محفوظة في التطبيق. اربط Google عشان تظهر في التقويم.',
          'needs-shared': 'مزامنة أعياد الميلاد تحتاج مساحة Google المشتركة.',
          syncing: 'جاري مزامنة أعياد الميلاد مع Google Calendar…',
          synced: 'أعياد الميلاد متزامنة مع Google Calendar.',
          permission: 'اسمح بإضافة تقويم أعياد الميلاد لما تجدّد ربط Google.',
          retry: 'مزامنة أعياد الميلاد متوقفة مؤقتًا.',
        })[birthdaySync.status]}</span>
        {(birthdaySync.status === 'permission' || birthdaySync.status === 'needs-shared' || birthdaySync.status === 'local') && (birthdayUrl
          ? <a href={birthdayUrl} target="_top" className="text-sky-600 dark:text-sky-400">ربط تقويم Google</a>
          : <button type="button" className="text-sky-600 dark:text-sky-400" onClick={() => {
            setCalendarError('');
            void connectAccount().then(birthdaySync.retry).catch(error => setCalendarError(error.message));
          }}>ربط تقويم Google</button>)}
        {birthdaySync.status === 'retry' && <button type="button" className="text-sky-600 dark:text-sky-400" onClick={birthdaySync.retry}>إعادة المحاولة</button>}
      </aside>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* People Gallery */}
        <section className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {people.map((person) => {
            const isDue = Boolean(person.nextFollowUpDate && person.nextFollowUpDate <= TODAY_ISO);
            const isSelected = selected?.id === person.id;

            return (
              <article
                key={person.id}
                className={`p-4 rounded-2xl border bg-surface flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'border-sky-500' : 'border-slate-200 dark:border-slate-800 hover:border-sky-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(person.id)}
                    className="flex items-center gap-3 text-right min-w-0"
                  >
                    <ContactAvatar person={person} />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">{person.name}</h2>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>{person.relation}</span>
                        {person.birthday && (
                          <>
                            <span>·</span>
                            <span className="font-mono-num flex items-center gap-0.5">
                              <Cake className="w-3 h-3 text-amber-500" />
                              {person.birthday}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center justify-between">
                    <span>آخر تواصل:</span>
                    <span className="font-mono-num text-slate-700 dark:text-slate-200">{person.lastContactDate || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>المتابعة القادمة:</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        isDue ? 'text-rose-500' : 'text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {person.nextFollowUpDate || 'بدون خطة'} {isDue ? '(مستحقة)' : ''}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => logContactToday(person.id)}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>تواصلت اليوم</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(person.id)}
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    السجل
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Contact Log & Editable Follow-Up / Project Link Pane */}
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-5 space-y-4">
          {selected ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ContactAvatar person={selected} />
                  <div className="min-w-0">
                    <h2 className="text-base font-bold truncate">{selected.name}</h2>
                    {contactPhone(selected) && <bdi className="block text-xs text-slate-500">{contactPhone(selected)}</bdi>}
                    {contactEmail(selected) && <bdi className="block break-all text-xs text-slate-500">{contactEmail(selected)}</bdi>}
                  </div>
                </div>
                <button type="button" onClick={() => setEditor(selected)}
                  className="flex gap-1 rounded-xl bg-raised px-3 py-2 text-xs"><Pencil className="size-4" />تعديل الشخص</button>
              </div>
              {selected.nextFollowUpDate && <button type="button" onClick={() => navigateToApp('calendar')}
                className="flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400"><Calendar className="size-4" />متابعة في {selected.nextFollowUpDate}</button>}
              {linkedDebts.length > 0 && <button type="button" onClick={() => navigateToApp('finances', { focusItemId: linkedDebts.length === 1 ? linkedDebts[0].id : 'debts' })}
                className="flex items-center gap-1 rounded-lg bg-subtle px-2 py-1 text-xs"><Wallet className="size-4" />خطط السداد المرتبطة ({linkedDebts.length})</button>}

              <div className="text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">مشروع مرتبط (اختياري)</span>
                  <ThemedSelect aria-label="المشروع المرتبط"
                    value={selected.linkedProjectId ?? ''}
                    onValueChange={selectedValue => updatePerson(selected.id, { linkedProjectId: selectedValue || undefined })}
                    className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">بدون مشروع</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </ThemedSelect>
                </label>
              </div>

              {selected.linkedProjectId && (
                <button
                  type="button"
                  onClick={() => navigateToApp('para', { focusItemId: selected.linkedProjectId })}
                  className="w-full p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-600 dark:text-sky-300 flex items-center justify-between"
                >
                  <span className="flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5" />
                    <span>{projects.find((p) => p.id === selected.linkedProjectId)?.title}</span>
                  </span>
                  <span>فتح المشروع ←</span>
                </button>
              )}

              {selected.linkedTaskId && (
                <button
                  type="button"
                  onClick={() => navigateToApp('tasks', { focusItemId: selected.linkedTaskId })}
                  className="w-full p-2.5 rounded-xl bg-subtle border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between"
                >
                  <span className="truncate">
                    مهمة مرتبطة: {tasks.find((t) => t.id === selected.linkedTaskId)?.title}
                  </span>
                  <span className="text-sky-500 shrink-0">فتح ←</span>
                </button>
              )}

              {/* Log New Contact Note */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  logContactToday(selected.id, contactNote.trim() || 'تواصلت اليوم');
                  setContactNote('');
                }}
                className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800"
              >
                <input
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="أضف ملخص تواصل اليوم..."
                  className="flex-1 h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold shrink-0"
                >
                  تسجيل
                </button>
              </form>

              <div className="space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-sky-500" />
                  <span>سجل التواصل ({selected.logs.length})</span>
                </div>
                {selected.logs.map((lg) => (
                  <div
                    key={lg.id}
                    className="p-3 rounded-xl bg-subtle border border-slate-200/70 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{lg.channel}</span>
                      <span className="font-mono-num">{lg.date}</span>
                      <button type="button" aria-label={`إزالة متابعة ${lg.date}`} className="p-1 text-rose-500" onClick={() =>
                        updatePerson(selected.id, { logs: selected.logs.filter(log => log.id !== lg.id) })}><X className="size-3.5" /></button>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200">{lg.note}</p>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </aside>
      </div>

      {editor && <PersonEditor key={editor === 'new' ? 'new' : editor.id} existing={editor === 'new' ? undefined : editor}
        close={() => setEditor(undefined)} afterTrash={() => setSelectedId('')} save={person => {
          if (editor === 'new') setSelectedId(addPerson(person));
          else updatePerson(editor.id, person);
          setEditor(undefined);
        }} />}
    </div>
  );
}

const contactPhone = (person: PersonItem) => person.phone ?? (person.phoneOrEmail?.includes('@') ? '' : person.phoneOrEmail) ?? '';
const contactEmail = (person: PersonItem) => person.email ?? (person.phoneOrEmail?.includes('@') ? person.phoneOrEmail : '') ?? '';
const field = 'block w-full mt-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-inset px-3 py-2';
const contactPhoto = (value?: string) => value && /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/u.test(value) ? value : undefined;

function ContactAvatar({ person }: { person: Pick<PersonItem, 'name' | 'photo' | 'color'> }) {
  const photo = contactPhoto(person.photo);
  return <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl font-bold text-white" style={{ backgroundColor: person.color }}>
    {photo ? <img src={photo} alt="" className="size-full object-cover" />
      : <span aria-hidden="true">{person.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('')}</span>}
  </div>;
}

function PersonEditor({ existing, close, afterTrash, save }: {
  existing?: PersonItem; close: () => void; afterTrash: () => void; save: (person: Omit<PersonItem, 'id' | 'logs'>) => void;
}) {
  const [name, setName] = useState(existing?.name ?? '');
  const [phone, setPhone] = useState(existing ? contactPhone(existing) : '');
  const [email, setEmail] = useState(existing ? contactEmail(existing) : '');
  const [photo, setPhoto] = useState(existing?.photo);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [relation, setRelation] = useState<PersonItem['relation']>(existing?.relation ?? 'غير مصنّف');
  const [day, setDay] = useState(existing?.birthday?.slice(3) ?? '');
  const [month, setMonth] = useState(existing?.birthday?.slice(0, 2) ?? '');
  const [year, setYear] = useState(existing?.birthYear?.toString() ?? '');
  const [followUp, setFollowUp] = useState(Boolean(existing?.nextFollowUpDate));
  const [nextDate, setNextDate] = useState(existing?.nextFollowUpDate || shiftIsoDate(TODAY_ISO, 7));
  const [interval, setIntervalDays] = useState(String(existing?.followUpDays ?? 7));
  const [error, setError] = useState('');
  const title = existing ? 'تعديل الشخص' : 'إضافة شخص جديد';

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const birthday = parsePersonBirthday(day, month, year);
    const days = wholeNumber(interval, 1, 365);
    if (!name.trim()) return setError('اكتب اسم الشخص.');
    if (!birthday) return setError('راجع اليوم والشهر وسنة الميلاد.');
    if (followUp && (!days || !nextDate)) return setError('اختَر موعد المتابعة وعدد الأيام بين المتابعات.');
    save({ name: name.trim(), phone: phone.trim() || undefined, email: email.trim() || undefined,
      phoneOrEmail: phone.trim() || email.trim() || undefined, photo, relation, color: existing?.color ?? '#0EA5E9',
      lastContactDate: existing?.lastContactDate ?? '', nextFollowUpDate: followUp ? nextDate : '',
      followUpDays: followUp ? days : undefined, birthday: birthday.birthday, birthYear: birthday.birthYear,
      birthdayZone: birthday.birthday ? existing?.birthdayZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
      birthdayTracked: Boolean(birthday.birthday || existing?.birthday || existing?.birthdayTracked) || undefined,
      linkedProjectId: existing?.linkedProjectId, linkedTaskId: existing?.linkedTaskId });
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-3" onClick={close}>
    <form role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg max-h-[90dvh] overflow-auto space-y-3 rounded-2xl bg-surface p-4 shadow-xl"
      onClick={event => event.stopPropagation()} onSubmit={submit}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <button type="button" className="grid size-10 place-items-center rounded-xl bg-raised" aria-label="إغلاق" onClick={close}><X className="size-4" /></button>
      </header>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">الاسم<input autoFocus required className={field} value={name} maxLength={120} onChange={event => setName(event.target.value)} /></label>
        <label className="text-sm">رقم الهاتف<input className={field} value={phone} type="tel" maxLength={40} onChange={event => setPhone(event.target.value)} /></label>
      </div>
      <details open={existing ? true : undefined} className="space-y-3 rounded-xl bg-subtle p-3">
        <summary className="cursor-pointer text-sm font-semibold">الصورة والبريد وتاريخ الميلاد</summary>
        <div className="flex flex-wrap items-center gap-2">
          <ContactAvatar person={{ name, photo, color: existing?.color ?? '#0EA5E9' }} />
          <label className="cursor-pointer rounded-lg bg-raised px-2 py-1.5 text-xs">
            اختيار صورة
            <input type="file" accept="image/*" className="sr-only" disabled={photoBusy} onChange={async event => {
              const file = event.target.files?.[0];
              if (!file) return;
              setPhotoBusy(true);
              setError('');
              try {
                const image = await localImage(file, 256);
                if (image.length > 96_000 || !contactPhoto(image)) throw new Error('اختَر صورة بحجم أصغر.');
                setPhoto(image);
              } catch (error) { setError((error as Error).message || 'تعذّر فتح الصورة.'); }
              finally { setPhotoBusy(false); }
            }} />
          </label>
          {photo && <button type="button" className="text-xs text-rose-500" onClick={() => setPhoto(undefined)}>إزالة الصورة</button>}
        </div>
        <label className="text-sm">البريد الإلكتروني<input className={field} value={email} type="email" maxLength={254} dir="ltr"
          onChange={event => setEmail(event.target.value)} /></label>
        <fieldset className="grid grid-cols-3 gap-2 text-sm">
          <legend className="mb-1 font-semibold">تاريخ الميلاد</legend>
          <label>اليوم<input className={field} value={day} inputMode="numeric" maxLength={2} onChange={event => setDay(event.target.value)} /></label>
          <label>الشهر<input className={field} value={month} inputMode="numeric" maxLength={2} onChange={event => setMonth(event.target.value)} /></label>
          <label>السنة (اختياري)<input className={field} value={year} inputMode="numeric" maxLength={4} onChange={event => setYear(event.target.value)} /></label>
        </fieldset>
        {(day || month) && <p className="text-xs text-slate-500">التذكير السنوي في Google Calendar الساعة ٩ صباحًا.</p>}
      </details>
      {existing && <fieldset className="space-y-2 rounded-xl bg-subtle p-3">
        <legend className="px-1 text-sm font-semibold">خطة التواصل</legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={followUp} onChange={event => setFollowUp(event.target.checked)} />تفعيل متابعة دورية</label>
        {followUp && <div className="grid grid-cols-2 gap-2 text-sm">
          <label>المتابعة القادمة<DateField aria-label="موعد المتابعة القادمة" required className={field} value={nextDate} onValueChange={setNextDate} /></label>
          <label>التكرار بالأيام<input className={field} inputMode="numeric" maxLength={3} value={interval} onChange={event => setIntervalDays(event.target.value)} /></label>
        </div>}
        <label className="text-sm">نوع العلاقة
          <ThemedSelect aria-label="نوع العلاقة" className={field} value={relation} onValueChange={value => setRelation(value as PersonItem['relation'])}>
            <option>غير مصنّف</option><option>عائلة</option><option>صديق مقرب</option><option>عمل</option><option>مرشد</option>
          </ThemedSelect>
        </label>
      </fieldset>}
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      <footer className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <button type="submit" disabled={photoBusy} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">حفظ</button>
          <button type="button" onClick={close} className="rounded-xl bg-raised px-3 py-2 text-sm">إلغاء</button>
        </div>
        {existing && <TrashRecordButton kind="people" id={existing.id} label={existing.name} text="نقل للسلة" after={() => { afterTrash(); close(); }} />}
      </footer>
    </form>
  </div>;
}
