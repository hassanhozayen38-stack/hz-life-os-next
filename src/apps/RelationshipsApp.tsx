import { RecordEditButton } from '../components/RecordEditButton';
import React, { useEffect, useState } from 'react';
import { Cake, Calendar, Check, FolderKanban, MessageCircle, Plus, X } from 'lucide-react';
import { useLifeOS } from '../store/LifeOSContext';
import type { PersonItem } from '../types/lifeos';
import { shiftIsoDate, TODAY_ISO } from '../utils/lifeOsLogic';

export function RelationshipsApp() {
  const {
    people,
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
  const [addModalOpen, setAddModalOpen] = useState(false);

  useEffect(() => {
    if (focusedItemId && people.some((p) => p.id === focusedItemId)) {
      setSelectedId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, people, clearFocusedItem]);

  const selected = people.find((p) => p.id === selectedId) ?? people[0] ?? null;
  const projects = paraItems.filter((p) => p.kind === 'project');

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
          onClick={() => setAddModalOpen(true)}
          className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة شخص</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* People Gallery */}
        <section className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {people.map((person) => {
            const initials = person.name
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('');
            const isDue = person.nextFollowUpDate <= TODAY_ISO;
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
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-base shrink-0"
                      style={{ backgroundColor: person.color }}
                    >
                      {initials}
                    </div>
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
                    <span className="font-mono-num text-slate-700 dark:text-slate-200">{person.lastContactDate}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>المتابعة القادمة:</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        isDue ? 'text-rose-500' : 'text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {person.nextFollowUpDate} {isDue ? '(مستحقة)' : ''}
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
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">{selected.name}</h2>
                  <p className="text-xs text-slate-500">{selected.relation}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToApp('calendar')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>عرض في التقويم</span>
                </button>
                <RecordEditButton key={selected.id} kind="people" id={selected.id} label={selected.name} afterTrash={() => setSelectedId("")}
                  fields={[{ name: 'name', label: 'الاسم', value: selected.name, required: true },
                    { name: 'contact', label: 'رقم الهاتف أو البريد', value: selected.phoneOrEmail ?? '' }]}
                  save={value => updatePerson(selected.id, { name: value('name'), phoneOrEmail: value('contact') || undefined })} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500">تاريخ المتابعة القادمة</span>
                  <input
                    type="date"
                    value={selected.nextFollowUpDate}
                    onChange={(e) => updatePerson(selected.id, { nextFollowUpDate: e.target.value })}
                    className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-slate-500">دورية المتابعة بالأيام</span>
                  <input type="number" min={1} max={365} value={selected.followUpDays ?? 7} onChange={event => {
                    if (event.target.validity.valid && event.target.value) updatePerson(selected.id, { followUpDays: Number(event.target.value) });
                  }} className="w-full rounded-lg p-2 border border-slate-200 dark:border-slate-700 dark:bg-inset" />
                </label>

                <label className="space-y-1">
                  <span className="text-slate-500">مشروع مرتبط (اختياري)</span>
                  <select
                    value={selected.linkedProjectId ?? ''}
                    onChange={(e) => updatePerson(selected.id, { linkedProjectId: e.target.value || undefined })}
                    className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">بدون مشروع</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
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

      {addModalOpen && (
        <AddPersonModal
          onClose={() => setAddModalOpen(false)}
          onAdd={(p) => {
            addPerson(p);
            setAddModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AddPersonModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (p: Omit<PersonItem, 'id' | 'logs'>) => void;
}) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<PersonItem['relation']>('صديق مقرب');
  const [birthday, setBirthday] = useState('');
  const [followUpDays, setFollowUpDays] = useState(7);
  const [contact, setContact] = useState('');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onAdd({
            name: name.trim(),
            relation,
            color: '#0EA5E9',
            lastContactDate: TODAY_ISO,
            nextFollowUpDate: shiftIsoDate(TODAY_ISO, followUpDays),
            followUpDays,
            phoneOrEmail: contact.trim() || undefined,
            birthday: birthday || undefined,
          });
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">إضافة شخص جديد</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق">
            <X className="w-4 h-4" />
          </button>
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="الاسم..."
          className="w-full h-10 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-sm outline-none"
        />
        <div className="grid grid-cols-2 gap-3 text-xs">
          <select
            value={relation}
            onChange={(e) => setRelation(e.target.value as PersonItem['relation'])}
            className="h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
          >
            <option value="عائلة">عائلة</option>
            <option value="صديق مقرب">صديق مقرب</option>
            <option value="عمل">عمل</option>
            <option value="مرشد">مرشد</option>
          </select>
          <input
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
            aria-label="عيد الميلاد MM-DD" placeholder="عيد الميلاد MM-DD" pattern="(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])"
            className="h-9 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label>دورية المتابعة بالأيام<input type="number" min={1} max={365} required value={followUpDays}
            onChange={event => setFollowUpDays(Number(event.target.value))}
            className="w-full h-9 px-2 rounded-lg dark:bg-inset border border-slate-200 dark:border-slate-700" /></label>
          <label>هاتف أو بريد<input value={contact} onChange={event => setContact(event.target.value)}
            className="w-full h-9 px-2 rounded-lg dark:bg-inset border border-slate-200 dark:border-slate-700" /></label>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-2 text-xs">
            إلغاء
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold">
            حفظ
          </button>
        </div>
      </form>
    </div>
  );
}
