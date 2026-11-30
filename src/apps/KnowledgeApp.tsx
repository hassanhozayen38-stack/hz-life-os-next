import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  History,
  Inbox,
  Link2,
  Pin,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { MarkdownPreview } from '../components/BrandMark';
import { useLifeOS } from '../store/LifeOSContext';
import { TODAY_ISO } from '../utils/lifeOsLogic';

export function KnowledgeApp() {
  const {
    inboxCaptures,
    addInboxCapture,
    convertCapture,
    notes,
    attachmentUrl,
    books,
    paraItems,
    addNote,
    updateNote,
    softDeleteNote,
    flashcards,
    addFlashcard,
    reviewFlashcard,
    focusedItemId,
    clearFocusedItem,
    navigateToApp,
  } = useLifeOS();

  const [section, setSection] = useState<'notes' | 'srs' | 'inbox'>('notes');
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [noteSearch, setNoteSearch] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string>('note-para-arch');
  const [editorMode, setEditorMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [captureInput, setCaptureInput] = useState('');

  // SRS state
  const [selectedDeck, setSelectedDeck] = useState<string>('الكل');
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [newCardFront, setNewCardFront] = useState('');
  const [newCardBack, setNewCardBack] = useState('');
  const [newCardType, setNewCardType] = useState<'concept' | 'language'>('language');

  const activeNotes = useMemo(() => notes.filter((n) => !n.deletedAt), [notes]);

  useEffect(() => {
    if (focusedItemId === 'review') { setSection('srs'); clearFocusedItem(); return; }
    if (focusedItemId && activeNotes.some((n) => n.id === focusedItemId)) {
      setSection('notes');
      setSelectedNoteId(focusedItemId);
      clearFocusedItem();
    }
  }, [focusedItemId, activeNotes, clearFocusedItem]);

  const categories = useMemo(
    () => ['الكل', ...Array.from(new Set(activeNotes.map((n) => n.category)))],
    [activeNotes]
  );

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return activeNotes
      .filter((n) => {
        if (selectedCategory !== 'الكل' && n.category !== selectedCategory) return false;
        if (q && !n.title.toLowerCase().includes(q) && !n.content.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [activeNotes, selectedCategory, noteSearch]);

  const selectedNote = activeNotes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0] ?? null;

  // Backlinks pointing to selectedNote via [[Title]]
  const backlinks = useMemo(() => {
    if (!selectedNote) return [];
    return activeNotes.filter(
      (n) => n.id !== selectedNote.id && n.content.includes(`[[${selectedNote.title}]]`)
    );
  }, [activeNotes, selectedNote]);

  const decks = useMemo(() => ['الكل', ...Array.from(new Set(flashcards.map((f) => f.deck)))], [flashcards]);
  const dueCards = useMemo(
    () =>
      flashcards.filter(
        (c) => c.dueDate <= TODAY_ISO && (selectedDeck === 'الكل' || c.deck === selectedDeck)
      ),
    [flashcards, selectedDeck]
  );
  const currentCard = dueCards[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Header & Sub-App Switcher (Notes / SRS / Inbox) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">المعرفة والمراجعة المتباعدة</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ملاحظات Markdown مترابطة بأسلوب Obsidian + بطاقات مراجعة متباعدة للغات واقتباسات الكتب
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#11192C] border border-slate-200 dark:border-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setSection('notes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${
              section === 'notes' ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            الملاحظات ({activeNotes.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('srs')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              section === 'srs' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>المراجعة المتباعدة ({flashcards.filter((c) => c.dueDate <= TODAY_ISO).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('inbox')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
              section === 'inbox' ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>صندوق الوارد ({inboxCaptures.length})</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: 3-Pane Obsidian-Style Markdown Notes */}
      {section === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Pane 1: Categories & Tags */}
          <aside className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => {
                const created = addNote({
                  title: 'ملاحظة معرفية جديدة',
                  category: selectedCategory === 'الكل' ? 'هندسة المعرفة' : selectedCategory,
                  tags: ['جديد'],
                  content: '# ملاحظة جديدة\n\nاكتب أفكارك هنا واربطها عبر [[هيكلة نظام PARA في HZ Life OS]].',
                  attachments: [],
                  pinned: false,
                  favorite: false,
                });
                setSelectedNoteId(created.id);
              }}
              className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>ملاحظة جديدة</span>
            </button>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 px-1">التصنيفات</div>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs ${
                    selectedCategory === cat
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </aside>

          {/* Pane 2: Notes List */}
          <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-3.5 space-y-3">
            <input
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              placeholder="بحث في الملاحظات..."
              className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 text-xs outline-none"
            />
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto">
              {filteredNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedNoteId(n.id)}
                  className={`w-full p-3 rounded-xl border text-right space-y-1 transition-colors ${
                    selectedNote?.id === n.id
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0D1526]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold truncate">{n.title}</span>
                    {n.pinned && <Pin className="w-3 h-3 text-sky-500 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>{n.category}</span>
                    <span className="font-mono-num">{n.updatedAt}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Pane 3: Open Note (Markdown Editor + Preview + WikiLinks + Backlinks + History) */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-5 space-y-4">
            {selectedNote ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                  <input
                    value={selectedNote.title}
                    onChange={(e) => updateNote(selectedNote.id, { title: e.target.value })}
                    aria-label="عنوان الملاحظة"
                    className="text-lg font-bold bg-transparent outline-none flex-1 min-w-[200px]"
                  />
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => updateNote(selectedNote.id, { pinned: !selectedNote.pinned })}
                      aria-label="تثبيت الملاحظة"
                      className={`p-2 rounded-lg border ${
                        selectedNote.pinned ? 'border-sky-500 text-sky-500 bg-sky-500/10' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateNote(selectedNote.id, { favorite: !selectedNote.favorite })}
                      aria-label="تفضيل الملاحظة"
                      className={`p-2 rounded-lg border ${
                        selectedNote.favorite ? 'border-amber-500 text-amber-400 bg-amber-500/10' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0D1526]">
                      {(['edit', 'split', 'preview'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setEditorMode(m)}
                          className={`px-2 py-1 rounded text-[11px] ${
                            editorMode === m ? 'bg-sky-600 text-white font-semibold' : ''
                          }`}
                        >
                          {m === 'edit' ? 'تحرير' : m === 'split' ? 'منقسم' : 'معاينة'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => softDeleteNote(selectedNote.id)}
                      aria-label="حذف الملاحظة إلى السلة"
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Metadata line (clean unboxed text) */}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>التصنيف: {selectedNote.category}</span>
                  <span>·</span>
                  <span>الوسوم: {selectedNote.tags.join(' / ')}</span>
                  {selectedNote.source && (
                    <>
                      <span>·</span>
                      <span>المصدر: {selectedNote.source}</span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <label>Project <select className="border dark:border-slate-700 rounded-lg p-1 dark:bg-[#0B1222]" value={selectedNote.projectId ?? ''}
                    onChange={event => updateNote(selectedNote.id, { projectId: event.target.value || undefined })}>
                    <option value="">بدون</option>{paraItems.filter(item => item.kind === 'project').map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select></label>
                  <label>Area <select className="border dark:border-slate-700 rounded-lg p-1 dark:bg-[#0B1222]" value={selectedNote.areaId ?? ''}
                    onChange={event => updateNote(selectedNote.id, { areaId: event.target.value || undefined })}>
                    <option value="">بدون</option>{paraItems.filter(item => item.kind === 'area').map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select></label>
                  <label>الكتاب <select className="border dark:border-slate-700 rounded-lg p-1 dark:bg-[#0B1222]" value={selectedNote.bookId ?? ''}
                    onChange={event => updateNote(selectedNote.id, { bookId: event.target.value || undefined, bookPage: undefined })}>
                    <option value="">بدون</option>{books.map(book => <option key={book.id} value={book.id}>{book.title}</option>)}
                  </select></label>
                  {selectedNote.bookId && <button className="text-sky-500" onClick={() => navigateToApp('library', { focusItemId: selectedNote.bookPage ?
                    selectedNote.bookId + ':' + selectedNote.bookPage : selectedNote.bookId })}>فتح {selectedNote.bookPage ? 'صفحة الكتاب' : 'الكتاب'}</button>}
                </div>
                {!!selectedNote.attachments.length && <div className="grid grid-cols-2 gap-2">{selectedNote.attachments.map((attachment, index) =>
                  attachmentUrl(attachment) ? <img key={index} src={attachmentUrl(attachment)} alt="مرفق الملاحظة" className="rounded-lg max-h-48" /> : null
                )}</div>}
                {/* Editor / Preview */}
                <div className={`grid gap-4 ${editorMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                  {(editorMode === 'edit' || editorMode === 'split') && (
                    <textarea
                      rows={12}
                      value={selectedNote.content}
                      onChange={(e) => updateNote(selectedNote.id, { content: e.target.value })}
                      className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 text-xs font-mono leading-relaxed outline-none focus:border-sky-500"
                    />
                  )}
                  {(editorMode === 'preview' || editorMode === 'split') && (
                    <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-[#0D1526] border border-slate-200/80 dark:border-slate-800 min-h-[240px]">
                      <MarkdownPreview
                        content={selectedNote.content}
                        onWikiLinkClick={(targetTitle) => {
                          const found = activeNotes.find((n) => n.title === targetTitle);
                          if (found) setSelectedNoteId(found.id);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Backlinks & Revision History */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-sky-500" />
                      <span>الروابط الخلفية (Backlinks · {backlinks.length})</span>
                    </div>
                    {backlinks.length === 0 ? (
                      <p className="text-slate-400">لا تشير ملاحظات أخرى إلى هذه الصفحة بعد.</p>
                    ) : (
                      backlinks.map((bl) => (
                        <button
                          key={bl.id}
                          type="button"
                          onClick={() => setSelectedNoteId(bl.id)}
                          className="block text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          ← {bl.title}
                        </button>
                      ))
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-violet-400" />
                      <span>تاريخ التعديلات</span>
                    </div>
                    {selectedNote.revisions.slice(0, 2).map((rev, idx) => (
                      <div key={idx} className="text-slate-500">
                        <span className="font-mono-num">{rev.timestamp}</span> — {rev.summary}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">اختر ملاحظة أو أنشئ ملاحظة جديدة.</div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: Spaced Repetition (SRS) Review Session */}
      {section === 'srs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Decks & Add Card */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-4 space-y-2">
              <div className="text-xs font-bold">المجموعات (Decks)</div>
              {decks.map((d) => {
                const due = flashcards.filter(
                  (c) => c.dueDate <= TODAY_ISO && (d === 'الكل' || c.deck === d)
                ).length;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setSelectedDeck(d);
                      setAnswerRevealed(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-xs flex items-center justify-between ${
                      selectedDeck === d
                        ? 'bg-violet-600 text-white font-semibold'
                        : 'bg-slate-50 dark:bg-[#0D1526] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className="truncate">{d}</span>
                    <span className="font-mono-num">{due} مستحقة</span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCardFront.trim() || !newCardBack.trim()) return;
                addFlashcard({
                  deck: newCardType === 'language' ? 'German B1 — اللغة الألمانية' : 'مفاهيم الإنتاجية والمعرفة',
                  cardType: newCardType,
                  front: newCardFront.trim(),
                  back: newCardBack.trim(),
                });
                setNewCardFront('');
                setNewCardBack('');
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-4 space-y-3 text-xs"
            >
              <div className="font-bold">إضافة بطاقة جديدة</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewCardType('language')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold ${
                    newCardType === 'language' ? 'bg-violet-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  تعلّم لغات
                </button>
                <button
                  type="button"
                  onClick={() => setNewCardType('concept')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold ${
                    newCardType === 'concept' ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  مفهوم / اقتباس
                </button>
              </div>
              <input
                value={newCardFront}
                onChange={(e) => setNewCardFront(e.target.value)}
                placeholder={newCardType === 'language' ? 'الكلمة (مثل: die Erfahrung)' : 'السؤال'}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 outline-none"
              />
              <input
                value={newCardBack}
                onChange={(e) => setNewCardBack(e.target.value)}
                placeholder={newCardType === 'language' ? 'المعنى والمثال' : 'الإجابة'}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 outline-none"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold"
              >
                حفظ البطاقة
              </button>
            </form>
          </aside>

          {/* Active Flashcard Review Stage */}
          <section className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-6 sm:p-8 space-y-6">
            {currentCard ? (
              <>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{currentCard.deck}</span>
                  <span className="font-mono-num">
                    متبقي {dueCards.length} بطاقات · معامل السهولة {currentCard.easeFactor}
                  </span>
                </div>

                <div className="min-h-[220px] rounded-2xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-slate-800 p-6 flex flex-col items-center justify-center text-center gap-3">
                  <span className="text-[11px] font-semibold text-violet-500">
                    {currentCard.cardType === 'language' ? 'بطاقة لغة' : 'بطاقة معرفة / اقتباس'}
                  </span>
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white leading-snug max-w-xl">
                    {currentCard.front}
                  </h2>
                  {currentCard.pronunciation && (
                    <div className="text-sm font-mono text-slate-500" dir="ltr">
                      {currentCard.pronunciation}
                    </div>
                  )}

                  {answerRevealed && (
                    <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 w-full max-w-xl space-y-2">
                      <div className="text-lg font-semibold text-sky-600 dark:text-sky-300">
                        {currentCard.back}
                          {attachmentUrl(currentCard.attachment) && <img className="mt-2 rounded-md max-h-56" src={attachmentUrl(currentCard.attachment)} alt="قصاصة الكتاب" />}

                      </div>
                      {currentCard.example && (
                        <p className="text-xs text-slate-500 italic" dir="ltr">
                          “{currentCard.example}”
                        </p>
                      )}
                      {currentCard.sourceTitle && (
                        <button
                          type="button"
                          onClick={() => {
                            if (currentCard.sourceBookId) {
                              navigateToApp('library', { focusItemId: currentCard.sourceBookPage ? currentCard.sourceBookId + ':' + currentCard.sourceBookPage : currentCard.sourceBookId });
                            } else if (currentCard.sourceNoteId) {
                              setSection('notes');
                              setSelectedNoteId(currentCard.sourceNoteId);
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs text-violet-500 hover:underline pt-1"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>المصدر: {currentCard.sourceTitle}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {!answerRevealed ? (
                  <button
                    type="button"
                    onClick={() => setAnswerRevealed(true)}
                    className="w-full py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold"
                  >
                    كشف الإجابة
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {([
                      ['again', 'نسيت', 'غدًا (1 يوم)', 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 border-rose-500/30'],
                      ['hard', 'صعب', 'بعد قليل', 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/30'],
                      ['good', 'جيد', 'موعد قياسي', 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border-sky-500/30'],
                      ['easy', 'سهل', 'فترة أطول', 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'],
                    ] as const).map(([rating, label, sub, cls]) => (
                      <button
                        key={rating}
                        type="button"
                        onClick={() => {
                          reviewFlashcard(currentCard.id, rating);
                          setAnswerRevealed(false);
                        }}
                        className={`p-3 rounded-xl border text-center transition-colors ${cls}`}
                      >
                        <div className="text-sm font-bold">{label}</div>
                        <div className="text-[11px] opacity-80 mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="py-16 text-center space-y-2">
                <div className="text-lg font-bold text-emerald-500">أحسنت! أنهيت كل البطاقات المستحقة اليوم</div>
                <p className="text-xs text-slate-500">
                  يمكنك تحويل اقتباس جديد من «مكتبتي» أو إضافة بطاقة لغة جديدة لتجربة المراجعة الفورية.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 3: Quick Capture Inbox */}
      {section === 'inbox' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11192C] p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!captureInput.trim()) return;
              addInboxCapture(captureInput);
              setCaptureInput('');
            }}
            className="flex items-center gap-2"
          >
            <input
              value={captureInput}
              onChange={(e) => setCaptureInput(e.target.value)}
              placeholder="التقط فكرة سريعة ثم حوّلها لاحقًا إلى ملاحظة أو مهمة أو مشروع..."
              className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-sky-600 text-white text-xs font-semibold shrink-0"
            >
              التقاط
            </button>
          </form>

          {inboxCaptures.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">صندوق الوارد فارغ تمامًا.</div>
          ) : (
            <div className="space-y-2.5">
              {inboxCaptures.map((cap) => (
                <div
                  key={cap.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium">{cap.text}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {cap.createdAt} · {cap.source}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
                    <button
                      type="button"
                      onClick={() => convertCapture(cap.id, 'note')}
                      className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-semibold"
                    >
                      تحويل لملاحظة
                    </button>
                    <button
                      type="button"
                      onClick={() => convertCapture(cap.id, 'task')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                    >
                      تحويل لمهمة
                    </button>
                    <button
                      type="button"
                      onClick={() => convertCapture(cap.id, 'project')}
                      className="px-2.5 py-1.5 rounded-lg border border-violet-500/40 text-violet-600 dark:text-violet-300 font-medium"
                    >
                      تحويل لمشروع
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
