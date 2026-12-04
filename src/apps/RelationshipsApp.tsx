import { ContactAvatar, ContactFields, useContactForm } from '../components/ContactFields';
import { TrashRecordButton } from '../components/TrashRecordButton';
import { appsScriptWorkspaceUrl } from '../vault/google';
import { contactEmail, contactPhone, contactRelations, finishContact, type ContactDetails } from '../utils/contacts';
import React, { useEffect, useState } from 'react';
import { Cake, Calendar, Check, MessageCircle, Pencil, Plus, Wallet, X } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import type { PersonItem } from '../types/lifeos';
import { TODAY_ISO } from '../utils/lifeOsLogic';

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
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1 mt-0.5">
                        {contactRelations(person).map(category => <span key={category} className="rounded-md bg-raised px-1.5 py-0.5">{category}</span>)}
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

function PersonEditor({ existing, close, afterTrash, save }: {
  existing?: PersonItem; close: () => void; afterTrash: () => void; save: (person: ContactDetails) => void;
}) {
  const form = useContactForm(existing);
  const [error, setError] = useState('');
  const title = existing ? 'تعديل الشخص' : 'إضافة شخص جديد';

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.photoBusy) return;
    const details = finishContact(form.draft, existing);
    if (typeof details === 'string') return setError(details);
    save(details);
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-3" onClick={close}>
    <form role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg max-h-[90dvh] overflow-auto space-y-3 rounded-2xl bg-surface p-4 shadow-xl"
      onClick={event => event.stopPropagation()} onSubmit={submit}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{title}</h2>
        <button type="button" className="grid size-10 place-items-center rounded-xl bg-raised" aria-label="إغلاق" onClick={close}><X className="size-4" /></button>
      </header>
      <ContactFields form={form} existing={existing} autofocus error={setError} />
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      <footer className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <button type="submit" disabled={form.photoBusy} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">حفظ</button>
          <button type="button" onClick={close} className="rounded-xl bg-raised px-3 py-2 text-sm">إلغاء</button>
        </div>
        {existing && <TrashRecordButton kind="people" id={existing.id} label={existing.name} text="نقل للسلة" after={() => { afterTrash(); close(); }} />}
      </footer>
    </form>
  </div>;
}
