import { localImage } from '../vault/image';
import React, { useMemo, useState } from 'react';
import { Calendar, Image as ImageIcon, Plus, Save, Search, Sparkles, Upload } from 'lucide-react';
import { MarkdownPreview } from '../components/BrandMark';
import { useLifeOS } from '../store/LifeOSContext';
import type { JournalEntry } from '../types/lifeos';
import { isHabitCompletedOnDate, shiftIsoDate, TODAY_ISO } from '../utils/lifeOsLogic';

const MOODS: JournalEntry['mood'][] = ['رائع', 'هادئ', 'مركز', 'مرهق', 'متوتر'];

export function JournalApp() {
  const { journalEntries, saveJournalEntry, tasks, habits, books } = useLifeOS();

  const [selectedDate, setSelectedDate] = useState(TODAY_ISO);
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'yearly'>('all');
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [photoError, setPhotoError] = useState('');
  const [googlePhotosOpen, setGooglePhotosOpen] = useState(false);

  const existing = journalEntries.find((j) => j.date === selectedDate);

  const [draft, setDraft] = useState<JournalEntry>(
    existing ?? {
      id: `j-${selectedDate}`,
      date: selectedDate,
      title: '',
      content: '',
      isDraft: true,
      mood: 'هادئ',
      energy: 4,
      gratitude: [],
      photos: [],
      reviewType: 'daily',
    }
  );
  const [newGratitude, setNewGratitude] = useState('');

  const selectDate = (dateIso: string) => {
    setSelectedDate(dateIso);
    const found = journalEntries.find((j) => j.date === dateIso);
    setDraft(
      found ?? {
        id: `j-${dateIso}`,
        date: dateIso,
        title: `تدوينة ${dateIso}`,
        content: '',
        isDraft: true,
        mood: 'هادئ',
        energy: 4,
        gratitude: [],
        photos: [],
        reviewType: 'daily',
      }
    );
  };

  const recentDates = useMemo(() => Array.from({ length: 14 }, (_, i) => shiftIsoDate(TODAY_ISO, -i)), []);

  const timelineEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return journalEntries.filter((j) => {
      if (reviewFilter !== 'all' && j.reviewType !== reviewFilter) return false;
      if (q && !j.title.toLowerCase().includes(q) && !j.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [journalEntries, reviewFilter, searchQuery]);

  // Automatic optional context summary for selected day (tasks, habits, reading)
  const dayCompletedTasks = tasks.filter((t) => !t.deletedAt && t.completedAt === selectedDate);
  const dayCompletedHabits = habits.filter((h) => !h.deletedAt && isHabitCompletedOnDate(h, selectedDate));
  const readingNow = books.filter((b) => b.status === 'reading');

  const handleLocalPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void localImage(file).then(url => setDraft(previous => ({
      ...previous, photos: [...previous.photos, { url, label: file.name, source: 'local' }],
    }))).catch(error => setPhotoError(error.message));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">اليوميات والمراجعات</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تدوين Markdown مع المزاج والطاقة والامتنان واختيار الصور من Google Photos أو جهازك
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => saveJournalEntry({ ...draft, isDraft: true })}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] text-xs font-medium"
          >
            حفظ كمسودة
          </button>
          <button
            type="button"
            onClick={() => saveJournalEntry({ ...draft, isDraft: false })}
            className="h-9 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>حفظ التدوينة</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Side Calendar & Reviews Timeline */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-500" />
                <span>اختيار التاريخ</span>
              </span>
              <span className="font-mono-num text-sky-500">{selectedDate}</span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {recentDates.map((d) => {
                const hasEntry = journalEntries.some((j) => j.date === d);
                const active = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => selectDate(d)}
                    className={`py-2 rounded-lg text-xs font-mono-num transition-colors ${
                      active
                        ? 'bg-sky-600 text-white font-bold'
                        : hasEntry
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                          : 'bg-slate-50 dark:bg-[#0D1526] text-slate-500'
                    }`}
                  >
                    {d.slice(8)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-4 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث في الخط الزمني..."
                className="w-full h-9 pr-8 pl-3 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 text-xs outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1 text-[11px]">
              {([
                ['all', 'الكل'],
                ['daily', 'يومي'],
                ['weekly', 'أسبوعي'],
                ['monthly', 'شهري'],
                ['yearly', 'سنوي'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setReviewFilter(id)}
                  className={`px-2.5 py-1 rounded-lg ${
                    reviewFilter === id ? 'bg-sky-600 text-white font-semibold' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {timelineEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => selectDate(entry.date)}
                  className={`w-full p-3 rounded-xl border text-right space-y-1 ${
                    selectedDate === entry.date
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0D1526]'
                  }`}
                >
                  <div className="text-xs font-bold truncate">{entry.title}</div>
                  <div className="text-[11px] text-slate-500 font-mono-num">
                    {entry.date} · {entry.mood} · طاقة {entry.energy}/5
                  </div>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Journal Markdown Editor + Mood/Energy/Gratitude + Photos + Day Context */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="عنوان تدوينة اليوم..."
              aria-label="عنوان التدوينة"
              className="text-lg font-bold bg-transparent outline-none flex-1 min-w-[200px]"
            />
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0D1526] text-xs">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`px-2.5 py-1 rounded ${mode === 'edit' ? 'bg-sky-600 text-white font-semibold' : ''}`}
              >
                كتابة
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`px-2.5 py-1 rounded ${mode === 'preview' ? 'bg-sky-600 text-white font-semibold' : ''}`}
              >
                معاينة
              </button>
            </div>
          </div>

          {/* Mood, Energy & Review Type */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="space-y-1.5">
              <span className="text-slate-500">المزاج</span>
              <div className="flex flex-wrap gap-1">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDraft({ ...draft, mood: m })}
                    className={`px-2.5 py-1 rounded-lg font-medium ${
                      draft.mood === m ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-slate-500">مستوى الطاقة ({draft.energy}/5)</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDraft({ ...draft, energy: lvl })}
                    className={`w-8 h-8 rounded-lg font-mono-num font-bold ${
                      lvl <= draft.energy ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1.5">
              <span className="text-slate-500">نوع المراجعة</span>
              <select
                value={draft.reviewType ?? 'daily'}
                onChange={(e) => setDraft({ ...draft, reviewType: e.target.value as JournalEntry['reviewType'] })}
                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700"
              >
                <option value="daily">تدوينة يومية</option>
                <option value="weekly">مراجعة أسبوعية</option>
                <option value="monthly">مراجعة شهرية</option>
                <option value="yearly">مراجعة سنوية</option>
              </select>
            </label>
          </div>

          {/* Markdown Body */}
          {mode === 'edit' ? (
            <textarea
              rows={8}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              placeholder="اكتب يومياتك بصيغة Markdown..."
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 text-sm leading-relaxed outline-none focus:border-sky-500"
            />
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-slate-800 min-h-[180px]">
              <MarkdownPreview content={draft.content || 'لا يوجد نص بعد.'} />
            </div>
          )}

          {/* Gratitude List */}
          <div className="space-y-2 text-xs">
            <div className="font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>امتنان اليوم</span>
            </div>
            <div className="space-y-1">
              {draft.gratitude.map((g, idx) => (
                <div key={idx} className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0D1526]">
                  • {g}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                value={newGratitude}
                onChange={(e) => setNewGratitude(e.target.value)}
                placeholder="أضف نقطة امتنان..."
                className="flex-1 h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newGratitude.trim()) return;
                  setDraft({ ...draft, gratitude: [...draft.gratitude, newGratitude.trim()] });
                  setNewGratitude('');
                }}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          {/* Photos: Explicit User-Driven Google Photos Picker + Local Photos Path */}
          <div className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold">الصور والمرفقات ({draft.photos.length})</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGooglePhotosOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300 font-semibold flex items-center gap-1.5"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>اختيار من Google Photos</span>
                </button>
                <label className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>صورة محلية</span>
                  <input type="file" accept="image/*" onChange={handleLocalPhoto} className="hidden" />
                </label>
              </div>
            </div>

            {photoError && <p role="alert" className="text-xs text-amber-500">{photoError}</p>}
            {googlePhotosOpen && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-sky-500/30 space-y-2">
                <div className="text-[11px] text-slate-500">
                  منتقي Google Photos (تحديد يدوي بواسطة المستخدم فقط — لا يتم سحب ألبومك تلقائيًا)
                </div>
                <p className="text-xs text-slate-500">على الهاتف، اختر تطبيق Google Photos من منتقي صور النظام إن ظهر ضمن المصادر.</p>
                <label className="inline-block px-3 py-2 border rounded-lg text-xs cursor-pointer dark:border-slate-700">
                  فتح منتقي الصور
                  <input type="file" accept="image/*" className="sr-only" onChange={handleLocalPhoto} />
                </label>
              </div>
            )}

            {draft.photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {draft.photos.map((ph, idx) => (
                  <div key={idx} className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                    <img src={ph.url} alt={ph.label} referrerPolicy="no-referrer" className="h-28 w-full object-cover" />
                    <div className="p-2 text-[11px] text-slate-500 truncate">
                      {ph.label} ({ph.source === 'google_photos' ? 'Google Photos' : 'محلية'})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Linked Day Context (Tasks, Habits, Readings) */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
            <div className="font-semibold text-slate-600 dark:text-slate-300">روابط اختيارية لأنشطة {selectedDate}</div>
            <div className="text-slate-500">
              المهام المكتملة: {dayCompletedTasks.length} · العادات المنجزة: {dayCompletedHabits.length} · القراءة الحالية:{' '}
              {readingNow.map((b) => b.title).join('، ')}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
