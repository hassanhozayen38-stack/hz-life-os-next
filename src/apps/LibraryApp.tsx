import { ThemedSelect } from '../components/Picker';
import { TimeField } from '../components/DateTimePicker';
import { RecordEditButton } from '../components/RecordEditButton';
import { TrashRecordButton } from '../components/TrashRecordButton';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookOpen,
  Cloud,
  CloudDownload,
  CloudOff,
  Highlighter,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { lookupBooks, type BookSuggestion } from '../vault/bookLookup';
import { drivePdfReference, pdfAccess, pickDrivePdf, type DrivePdfRef } from '../vault/google';
import { PdfReader } from './PdfReader';
import { useLifeOS } from '../store/LifeOSContext';
import type { BookItem } from '../types/lifeos';

export function LibraryApp() {
  const {
    books,
    account,
    pushToast,
    addBook,
    updateBook,
    addBookHighlight,
    convertHighlightToNote,
    convertHighlightToCard,
    focusedItemId,
    clearFocusedItem,
    navigateToApp,
  } = useLifeOS();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [selectedSeries, setSelectedSeries] = useState<string>('الكل');
  const [activeReaderBookId, setActiveReaderBookId] = useState<string | null>(null);
  const [progressBookId, setProgressBookId] = useState<string | null>(null);
  const [addBookModalOpen, setAddBookModalOpen] = useState(false);
  const [localPdf, setLocalPdf] = useState<File>();
  const [metadataBook, setMetadataBook] = useState<BookItem>();
  const [pdfLink, setPdfLink] = useState<BookItem>();

  useEffect(() => {
    if (!focusedItemId) return;
    if (focusedItemId === 'reader') {
      const last = [...books].filter(book => book.driveFileId || book.chapters.length).sort((a,b) => (b.lastReadAt ?? '').localeCompare(a.lastReadAt ?? ''))[0];
      if (last) setActiveReaderBookId(last.id);
      clearFocusedItem();
      return;
    }
    const id = focusedItemId.split(':')[0];
    if (books.some(book => book.id === id)) {
      setActiveReaderBookId(id);
      if (focusedItemId === id) clearFocusedItem();
    }
  }, [focusedItemId, books, clearFocusedItem]);

  // Hierarchical categories extracted from books (a book can appear in multiple categories)
  const categoryTree = useMemo(() => {
    const set = new Set<string>();
    for (const b of books) {
      for (const c of b.categories) set.add(c);
    }
    return ['الكل', ...Array.from(set)];
  }, [books]);

  const seriesList = useMemo(() => {
    const set = new Set<string>();
    for (const b of books) {
      if (b.series) set.add(b.series.name);
    }
    return ['الكل', ...Array.from(set)];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books
      .filter((b) => {
        if (q && !b.title.toLowerCase().includes(q) && !b.author.toLowerCase().includes(q) && !b.isbn.toLowerCase().includes(q)) {
          return false;
        }
        if (selectedCategory !== 'الكل' && !b.categories.includes(selectedCategory)) return false;
        if (selectedSeries !== 'الكل' && b.series?.name !== selectedSeries) return false;
        return true;
      })
      .sort((a, b) => (a.series?.order ?? 99) - (b.series?.order ?? 99));
  }, [books, search, selectedCategory, selectedSeries]);

  const readingStats = useMemo(() => {
    const totalPagesRead = books.reduce((s, b) => s + b.currentPage, 0);
    const finished = books.filter((b) => b.status === 'finished').length;
    const totalHighlights = books.reduce((s, b) => s + b.highlights.length, 0);
    return { totalPagesRead, finished, totalHighlights };
  }, [books]);

  const readerBook = books.find((b) => b.id === activeReaderBookId) ?? null;
  const progressBook = books.find((b) => b.id === progressBookId) ?? null;

  const openBook = (book: BookItem) => {
    if (book.driveFileId || book.chapters.length) setActiveReaderBookId(book.id);
    else setPdfLink(book);
  };
  const closeReader = () => { setActiveReaderBookId(null); setLocalPdf(undefined); };

  if (readerBook && (readerBook.driveFileId || localPdf)) {
    return <PdfReader key={readerBook.id} book={readerBook} localFile={localPdf} close={closeReader} />;
  }
  if (readerBook && readerBook.chapters.length) {
    return (
      <BookReaderView
        book={readerBook}
        onBack={() => setActiveReaderBookId(null)}
        onUpdateBook={(patch) => updateBook(readerBook.id, patch)}
        onAddHighlight={(hl) => addBookHighlight(readerBook.id, hl)}
        onConvertToNote={(hlId) => convertHighlightToNote(readerBook.id, hlId)}
        onConvertToCard={(hlId) => convertHighlightToCard(readerBook.id, hlId)}
        onOpenSrs={() => navigateToApp('knowledge')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Reading Stats + Add Book Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">مكتبتي والقارئ</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            <span>صفحات مقروءة: {readingStats.totalPagesRead}</span>
            <span>·</span>
            <span>مكتملة: {readingStats.finished}</span>
            <span>·</span>
            <span>اقتباسات محفوظة: {readingStats.totalHighlights}</span>
            <span>·</span>
            <span>المصدر السحابي: Google Drive (عند الطلب)</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddBookModalOpen(true)}
          className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة كتاب (Open Library)</span>
        </button>
      </div>

      {/* Layout: Hierarchical Category/Series Sidebar + Visual Real Bookshelf */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Tree Categories & Series Filter Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالعنوان، المؤلف أو ISBN..."
              aria-label="بحث في المكتبة"
              className="w-full h-9 pr-9 pl-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-sky-500"
            />
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-500 px-2 pb-1">التصنيفات الشجرية</div>
            {categoryTree.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`w-full text-right px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  selectedCategory === cat
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-1 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 px-2 pb-1">السلاسل (مرتّبة بالأجزاء)</div>
            {seriesList.map((ser) => (
              <button
                key={ser}
                type="button"
                onClick={() => setSelectedSeries(ser)}
                className={`w-full text-right px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  selectedSeries === ser
                    ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong'
                }`}
              >
                {ser}
              </button>
            ))}
          </div>
        </aside>

        {/* Visual Real Bookshelf (Architectural Shelf Rows) */}
        <section className="lg:col-span-9 space-y-6">
          {filteredBooks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-12 text-center space-y-2">
              <p className="text-sm font-semibold">لا توجد كتب مطابقة للبحث أو التصنيف</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('الكل');
                  setSelectedSeries('الكل');
                }}
                className="text-xs text-sky-600 dark:text-sky-400 underline"
              >
                عرض كل الرفوف
              </button>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-surface p-5 sm:p-6 space-y-6">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>رف الكتب التفاعلي · الكتب لا تُحمّل تلقائيًا على الجهاز إلا باختيارك</span>
                <span className="font-mono-num">{filteredBooks.length} كتب</span>
              </div>

              {/* Books sitting directly on a crisp physical shelf ledge */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-5 gap-y-8">
                {filteredBooks.map((book) => {
                  const pct = Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100);
                  return (
                    <article key={book.id} className="flex flex-col justify-between group">
                      <div className="flex flex-col items-center">
                        {/* Book Cover with physical spine shadow */}
                        <button
                          type="button"
                          onClick={() => openBook(book)}
                          aria-label={`فتح قارئ ${book.title}`}
                          className="relative w-36 h-52 rounded-r-md rounded-l-xl overflow-hidden shadow-xl transition-transform duration-200 group-hover:-translate-y-1.5 border border-white/10"
                        >
                          {book.coverImage ? (
                            <img
                              src={book.coverImage}
                              alt={book.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              className="w-full h-full p-3 flex flex-col justify-between text-white text-right"
                              style={{ background: `linear-gradient(155deg, ${book.coverColor} 0%, #0F172A 100%)` }}
                            >
                              <span className="text-[10px] font-mono opacity-80">{book.format}</span>
                              <div className="text-sm font-bold leading-snug">{book.title}</div>
                              <div className="text-[10px] opacity-80">{book.author}</div>
                            </div>
                          )}
                          {/* Spine crease highlight */}
                          <div className="absolute inset-y-0 right-0 w-2.5 bg-gradient-to-l from-black/35 via-white/10 to-transparent pointer-events-none" />
                          {/* Series order */}
                          {book.series && (
                            <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[10px] font-mono-num">
                              جزء {book.series.order}
                            </span>
                          )}
                        </button>
                        {/* Shelf plank directly under book */}
                        <div className="w-full h-3.5 rounded-md bookshelf-ledge mt-1" />
                      </div>

                      {/* Book Info, Progress Bar, Drive Status & Actions */}
                      <div className="pt-3 space-y-2">
                        <div>
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{book.title}</h2>
                          <p className="text-xs text-slate-500 truncate">{book.author}</p>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500">
                            <span>
                              ص {book.currentPage}/{book.totalPages} (أبعد: {book.furthestPage})
                            </span>
                            <span className="font-bold text-sky-600 dark:text-sky-400">{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-strong overflow-hidden">
                            <div className="h-full bg-sky-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <button type="button" onClick={() => setPdfLink(book)} className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 text-[11px]">
                          <Cloud className="w-3.5 h-3.5" />
                          {book.driveFileId ? 'إدارة ملف Drive' : 'ربط ملف PDF'}
                        </button>

                        <div className="flex items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setActiveReaderBookId(book.id)}
                            className="flex-1 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>قراءة ({book.format})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setProgressBookId(book.id)}
                            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-muted dark:hover:bg-strong text-xs font-medium"
                          >
                            تحديث
                          </button>
                          <button type="button" className="p-2 text-xs" onClick={() => setMetadataBook(book)}>تعديل</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Update Progress / Rating / Re-read Modal */}
      {progressBook && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setProgressBookId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">تحديث التقدّم: {progressBook.title}</h2>
              <button
                type="button"
                onClick={() => setProgressBookId(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-lg hover:bg-muted dark:hover:bg-strong flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
              <button className="text-xs text-sky-500" onClick={() => { setMetadataBook(progressBook); setProgressBookId(null); }}>تحرير بيانات الكتاب</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">الصفحة الحالية</span>
                <input
                  type="number"
                  min={0}
                  max={progressBook.totalPages}
                  value={progressBook.currentPage}
                  onChange={(e) => {
                    const p = Math.max(0, Math.min(progressBook.totalPages, Number(e.target.value) || 0));
                    updateBook(progressBook.id, {
                      currentPage: p,
                      furthestPage: Math.max(progressBook.furthestPage, p),
                      status: p >= progressBook.totalPages ? 'finished' : 'reading',
                    });
                  }}
                  className="w-full h-9 px-2.5 rounded-lg bg-inset border border-slate-200 dark:border-slate-700 font-mono-num"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">الحالة</span>
                <ThemedSelect aria-label="حالة الكتاب"
                  value={progressBook.status}
                  onValueChange={selectedValue => updateBook(progressBook.id, { status: selectedValue as BookItem['status'] })}
                  className="w-full h-9 px-2 rounded-lg bg-inset border border-slate-200 dark:border-slate-700"
                >
                  <option value="reading">قيد القراءة</option>
                  <option value="want">أريد قراءته</option>
                  <option value="finished">مكتمل</option>
                  <option value="rereading">إعادة قراءة</option>
                </ThemedSelect>
              </label>
            </div>

            <div className="space-y-1 text-xs">
              <span className="text-slate-500">التقييم الشخصي (محفوظ عند تحديث بيانات الطبعة)</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => updateBook(progressBook.id, { rating: star })}
                    aria-label={`تقييم ${star} نجوم`}
                    className={star <= progressBook.rating ? 'text-amber-400' : 'text-slate-400'}
                  >
                    <Star className="w-5 h-5 fill-current" />
                  </button>
                ))}
              </div>
            </div>

            <label className="space-y-1 text-xs block">
              <span className="text-slate-500">ملاحظاتك الشخصية</span>
              <textarea
                rows={3}
                value={progressBook.personalNotes}
                onChange={(e) => updateBook(progressBook.id, { personalNotes: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 outline-none"
              />
            </label>
          </div>
        </div>
      )}

      {/* Add Book via Google Books / Open Library Lookup Modal */}
      {(addBookModalOpen || metadataBook) && <BookLookupModal
        initial={metadataBook}
        onClose={() => { setAddBookModalOpen(false); setMetadataBook(undefined); }}
        onSave={data => {
          if (metadataBook) updateBook(metadataBook.id, data);
          else addBook(data);
          setAddBookModalOpen(false); setMetadataBook(undefined);
        }} />}
      {pdfLink && <PdfLinkModal book={pdfLink} onClose={() => setPdfLink(undefined)}
        onLocal={file => { setLocalPdf(file); setActiveReaderBookId(pdfLink.id); setPdfLink(undefined); }}
        onLink={async file => {
          if (!account) throw new Error('اربط حساب Google من المزامنة والإعدادات');
          await pdfAccess(account, file);
          const drivePath = new URL('https://drive.google.com/file/d/' + file.id + '/view');
          if (file.resourceKey) drivePath.searchParams.set('resourcekey', file.resourceKey);
          updateBook(pdfLink.id, { driveFileId: file.id, driveResourceKey: file.resourceKey, drivePath: drivePath.href, format: 'PDF', driveStatus: 'cloud_only' });
          pushToast({ message: 'تم ربط ملف PDF', tone: 'success' });
          setPdfLink(undefined);
        }}
        onPick={() => account ? pickDrivePdf(account) : Promise.reject(new Error('اربط حساب Google من المزامنة والإعدادات'))} />}
    </div>
  );
}

function BookReaderView({
  book,
  onBack,
  onUpdateBook,
  onAddHighlight,
  onConvertToNote,
  onConvertToCard,
  onOpenSrs,
}: {
  book: BookItem;
  onBack: () => void;
  onUpdateBook: (patch: Partial<BookItem>) => void;
  onAddHighlight: (hl: { page: number; chapter: string; quote: string; note?: string }) => void;
  onConvertToNote: (hlId: string) => void;
  onConvertToCard: (hlId: string) => void;
  onOpenSrs: () => void;
}) {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [readerTheme, setReaderTheme] = useState<'night' | 'sepia' | 'light'>('night');
  const [fontSize, setFontSize] = useState(17);
  const [inTextQuery, setInTextQuery] = useState('');
  const [newQuote, setNewQuote] = useState('');
  const [newQuoteNote, setNewQuoteNote] = useState('');

  const chapter = book.chapters[chapterIdx] ?? book.chapters[0];
  const isBookmarked = book.bookmarks.includes(chapter.page);

  const themeClasses = {
    night: 'bg-[#0B1222] text-slate-200 border-slate-800',
    sepia: 'bg-[#F5EFE2] text-[#3B2E1E] border-[#E5D7BF]',
    light: 'bg-white text-slate-900 border-slate-200',
  }[readerTheme];

  const handleSaveHighlight = (e: React.FormEvent) => {
    e.preventDefault();
    const quoteText = newQuote.trim() || chapter.content.slice(0, 120);
    onAddHighlight({
      page: chapter.page,
      chapter: chapter.title,
      quote: quoteText,
      note: newQuoteNote.trim() || undefined,
    });
    setNewQuote('');
    setNewQuoteNote('');
  };

  return (
    <div className="space-y-4">
      {/* Reader Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للرف</span>
          </button>
          <span className="text-sm font-bold truncate">{book.title}</span>
          <span className="text-xs font-mono-num text-slate-500 shrink-0">({book.format})</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-muted">
            {([
              ['night', 'ليلي'],
              ['sepia', 'دافئ'],
              ['light', 'نهاري'],
            ] as const).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setReaderTheme(t)}
                className={`px-2 py-1 rounded ${readerTheme === t ? 'bg-sky-600 text-white font-semibold' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFontSize((f) => Math.max(14, f - 1))}
            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() => setFontSize((f) => Math.min(24, f + 1))}
            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700"
          >
            A+
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateBook({
                bookmarks: isBookmarked
                  ? book.bookmarks.filter((p) => p !== chapter.page)
                  : [...book.bookmarks, chapter.page],
              })
            }
            className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 ${
              isBookmarked ? 'border-amber-500 text-amber-500 bg-amber-500/10' : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{isBookmarked ? 'مُعلّمة' : 'علامة'}</span>
          </button>
        </div>
      </div>

      {book.driveStatus === 'missing_file' && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>الملف الأصلي غير موجود في المسار: {book.drivePath}. أعد ربط الملف من Google Drive أو استعرض الفهرس فقط.</span>
          </div>
          <button
            type="button"
            onClick={() => onUpdateBook({ driveStatus: 'offline_ready' })}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold shrink-0"
          >
            إعادة ربط الملف
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* TOC & Search Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-4">
          <input
            value={inTextQuery}
            onChange={(e) => setInTextQuery(e.target.value)}
            placeholder="بحث داخل نص الكتاب..."
            className="w-full h-9 px-3 rounded-xl bg-inset border border-slate-200 dark:border-slate-700 text-xs outline-none"
          />
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-500 px-1">فهرس الكتاب (TOC)</div>
            {book.chapters.map((ch, idx) => (
              <button
                key={ch.title}
                type="button"
                onClick={() => {
                  setChapterIdx(idx);
                  onUpdateBook({
                    currentPage: ch.page,
                    furthestPage: Math.max(book.furthestPage, ch.page),
                  });
                }}
                className={`w-full text-right p-2 rounded-xl text-xs transition-colors ${
                  idx === chapterIdx
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-muted dark:hover:bg-strong'
                }`}
              >
                <div>{ch.title}</div>
                <div className="text-[10px] font-mono-num opacity-70 mt-0.5">صفحة {ch.page}</div>
              </button>
            ))}
          </div>
        </aside>

        {/* Main Reading Surface */}
        <section className={`lg:col-span-5 rounded-2xl border p-6 sm:p-8 space-y-5 min-h-[380px] ${themeClasses}`}>
          <div className="flex items-center justify-between text-xs opacity-70 font-mono-num">
            <span>{chapter.title}</span>
            <span>ص {chapter.page} / {book.totalPages}</span>
          </div>
          <p style={{ fontSize: `${fontSize}px`, lineHeight: 1.85 }}>
            {inTextQuery.trim()
              ? chapter.content.split(new RegExp(`(${inTextQuery.trim()})`, 'gi')).map((part, i) =>
                  part.toLowerCase() === inTextQuery.trim().toLowerCase() ? (
                    <mark key={i} className="bg-amber-400/40 text-inherit rounded px-0.5">
                      {part}
                    </mark>
                  ) : (
                    part
                  )
                )
              : chapter.content}
          </p>

          <form onSubmit={handleSaveHighlight} className="pt-4 border-t border-current/15 space-y-2.5">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Highlighter className="w-3.5 h-3.5 text-amber-400" />
              <span>تظليل اقتباس من هذه الصفحة</span>
            </div>
            <input
              value={newQuote}
              onChange={(e) => setNewQuote(e.target.value)}
              placeholder="الصق أو اكتب الجملة المظلّلة (أو اتركه لالتقاط فقرة الفصل)..."
              className="w-full h-9 px-3 rounded-xl bg-black/15 border border-current/20 text-xs outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                value={newQuoteNote}
                onChange={(e) => setNewQuoteNote(e.target.value)}
                placeholder="ملاحظة شخصية (اختياري)..."
                className="flex-1 h-9 px-3 rounded-xl bg-black/15 border border-current/20 text-xs outline-none"
              />
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0"
              >
                حفظ التظليل
              </button>
            </div>
          </form>
        </section>

        {/* Highlights -> Convert to Knowledge Note OR Spaced Repetition Card */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-surface p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">التظليلات والاقتباسات ({book.highlights.length})</h2>
            <button
              type="button"
              onClick={onOpenSrs}
              className="text-xs text-violet-600 dark:text-violet-400 hover:underline"
            >
              فتح البطاقات ←
            </button>
          </div>

          <div className="space-y-3 max-h-[460px] overflow-y-auto">
            {book.highlights.map((hl) => (
              <div
                key={hl.id}
                className="p-3.5 rounded-xl bg-subtle border border-slate-200/80 dark:border-slate-800 space-y-2.5"
              >
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {hl.chapter} · ص {hl.page}
                </div>
                <p className="text-xs text-slate-900 dark:text-slate-100 leading-relaxed">«{hl.quote}»</p>
                {hl.note && <p className="text-[11px] text-slate-500">ملاحظة: {hl.note}</p>}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(hl.convertedToNoteId)}
                    onClick={() => onConvertToNote(hl.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                      hl.convertedToNoteId
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                    }`}
                  >
                    {hl.convertedToNoteId ? '✓ أُرسلت للمعرفة' : 'تحويل لملاحظة معرفة'}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(hl.convertedToCardId)}
                    onClick={() => onConvertToCard(hl.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                      hl.convertedToCardId
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{hl.convertedToCardId ? '✓ أُنشئت بطاقة مراجعة' : 'تحويل لبطاقة مراجعة'}</span>
                  </button>
                  <RecordEditButton kind="readingNotes" bookId={book.id} id={hl.id} label="ملاحظة القراءة"
                    fields={[{ name: 'note', label: 'ملاحظتك', value: hl.note ?? '', type: 'textarea' }]}
                    save={value => onUpdateBook({ highlights: book.highlights.map(row => row.id === hl.id
                      ? { ...row, note: value('note') || undefined } : row) })} />
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

const fieldClass = 'w-full rounded-xl bg-inset border border-slate-200 dark:border-slate-700 px-3 py-2 outline-none text-sm focus:border-sky-500';
const primaryClass = 'px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-45';
const secondaryClass = 'px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs';
const dialogClass = 'w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl';

function BookLookupModal({ initial, onClose, onSave }: {
  initial?: BookItem; onClose: () => void; onSave: (book: Omit<BookItem, 'id'>) => void;
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<BookSuggestion[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [author, setAuthor] = useState(initial?.author ?? '');
  const [isbn, setIsbn] = useState(initial?.isbn ?? '');
  const [edition, setEdition] = useState(initial?.edition ?? '');
  const [pages, setPages] = useState(initial?.totalPages ?? 0);
  const [coverImage, setCoverImage] = useState(initial?.coverImage ?? '');
  const [categories, setCategories] = useState(initial?.categories.join('، ') ?? '');
  const [series, setSeries] = useState(initial?.series?.name ?? '');
  const [seriesOrder, setSeriesOrder] = useState(initial?.series?.order ?? 1);
  const [reminder, setReminder] = useState(initial?.readingReminder ?? '');

  useEffect(() => {
    if (query.trim().length < 2) { setMatches([]); setBusy(false); setError(''); return; }
    const abort = new AbortController();
    setBusy(true); setError('');
    const timer = window.setTimeout(() => {
      void lookupBooks(query.trim(), abort.signal).then(setMatches)
        .catch(reason => { if (!abort.signal.aborted) setError(reason.message); })
        .finally(() => { if (!abort.signal.aborted) setBusy(false); });
    }, 450);
    return () => { abort.abort(); clearTimeout(timer); };
  }, [query]);

  const useEdition = (book: BookSuggestion) => {
    setTitle(book.title); setAuthor(book.author); setIsbn(book.isbn); setEdition(book.edition);
    setPages(book.pages); setCoverImage(book.coverImage ?? '');
  };

  return <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <form role="dialog" aria-modal="true" aria-label="بيانات الكتاب" className={dialogClass} onClick={event => event.stopPropagation()} onSubmit={event => {
      event.preventDefault();
      if (!title.trim()) return;
      onSave({
        format: 'PDF', status: 'want', coverColor: '#172554', currentPage: 0, furthestPage: 0, rereadCount: 0, rating: 0,
        personalNotes: '', driveStatus: 'missing_file', drivePath: '', fileSizeMb: 0, chapters: [], bookmarks: [], highlights: [],
        ...initial, title: title.trim(), author: author.trim(), isbn: isbn.trim(), edition: edition.trim(), totalPages: pages,
        coverImage: coverImage.startsWith('https://') ? coverImage : initial?.coverImage,
        categories: categories.split(/[,،]/).map(value => value.trim()).filter(Boolean),
        series: series.trim() ? { name: series.trim(), order: seriesOrder } : undefined, readingReminder: reminder || undefined,
      });
    }}>
      <div className="flex justify-between items-center">
        <h2 className="text-base font-bold">{initial ? 'تحرير بيانات الكتاب' : 'إضافة كتاب'}</h2>
        <button className={secondaryClass} type="button" onClick={onClose} aria-label="إغلاق"><X className="size-4" /></button>
      </div>
      <input className={fieldClass} placeholder="ابحث في Open Library بالعنوان أو المؤلف أو ISBN" value={query} onChange={event => setQuery(event.target.value)} />
      {busy && <p className="text-xs text-slate-500">جارٍ البحث…</p>}
      {error && <p role="alert" className="text-xs text-amber-500">{error}</p>}
      {matches.length > 0 && <div className="space-y-2 overflow-auto max-h-44">
        {matches.map(book => <button type="button" key={book.id} onClick={() => useEdition(book)}
          className="w-full flex items-center gap-3 text-right text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-800">
          {book.coverImage && <img src={book.coverImage} alt="" className="w-8 h-12 object-cover rounded" />}
          <span><strong>{book.title}</strong><br />{book.author} · {book.edition} · {book.isbn}</span>
        </button>)}
      </div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {([
          ['العنوان', title, setTitle], ['المؤلف', author, setAuthor], ['ISBN', isbn, setIsbn], ['الطبعة', edition, setEdition],
          ['رابط الغلاف', coverImage, setCoverImage], ['التصنيفات (مفصولة بفواصل)', categories, setCategories], ['السلسلة', series, setSeries],
        ] as const).map(([label, value, change]) => <label key={label} className="text-xs space-y-1">{label}<input className={fieldClass} value={value}
          required={label === 'العنوان'} onChange={event => change(event.target.value)} /></label>)}
        <label className="text-xs space-y-1">ترتيب السلسلة<input className={fieldClass} type="number" min={1} value={seriesOrder} onChange={event => setSeriesOrder(Number(event.target.value) || 1)} /></label>
        <label className="text-xs space-y-1">الصفحات<input className={fieldClass} type="number" min={0} value={pages} onChange={event => setPages(Number(event.target.value) || 0)} /></label>
        <label className="text-xs space-y-1">تذكير القراءة<TimeField aria-label="وقت تذكير القراءة" className={fieldClass} value={reminder} onValueChange={setReminder} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={primaryClass} type="submit">حفظ الكتاب</button>
        {initial && <TrashRecordButton kind="books" id={initial.id} label={initial.title} text="نقل للسلة" after={onClose} />}
      </div>
    </form>
  </div>;
}

function PdfLinkModal({ book, onClose, onLink, onPick, onLocal }: {
  book: BookItem; onClose: () => void; onLink: (file: DrivePdfRef) => Promise<void>;
  onPick: () => Promise<DrivePdfRef | undefined>; onLocal: (file: File) => void;
}) {
  const [url, setUrl] = useState(book.driveFileId ? book.drivePath : '');
  const linkedFile = drivePdfReference(url);
  const [grantRequired, setGrantRequired] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const apply = (action: () => Promise<void>) => {
    setBusy(true); setError('');
    void action().catch(reason => {
      setError(reason.message);
      if (reason.needsFileGrant) setGrantRequired(true);
    }).finally(() => setBusy(false));
  };
  return <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label="ربط ملف PDF" className={dialogClass} onClick={event => event.stopPropagation()}>
      <div className="flex justify-between items-center">
        <h2 className="text-base font-bold">ملف PDF · {book.title}</h2>
        <button className={secondaryClass} type="button" onClick={onClose} aria-label="إغلاق"><X className="size-4" /></button>
      </div>
      <input className={fieldClass} dir="ltr" placeholder="https://drive.google.com/file/d/…" value={url} onChange={event => { setUrl(event.target.value); setGrantRequired(false); setError(''); }} aria-label="رابط PDF على Drive" />
      {error && <p role="alert" className="text-xs text-amber-500">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primaryClass} disabled={busy || !linkedFile || grantRequired} onClick={() => apply(() => onLink(linkedFile!))}>حفظ الرابط</button>
        <button className={grantRequired ? primaryClass : secondaryClass} disabled={busy} onClick={() => apply(async () => {
          const selected = await onPick();
          if (!selected) return;
          if (grantRequired && linkedFile?.id !== selected.id) throw new Error('اختَر الملف المطابق للرابط الذي أدخلته.');
          await onLink({ ...selected, resourceKey: selected.resourceKey ?? (linkedFile?.id === selected.id ? linkedFile.resourceKey : undefined) });
        })}>{grantRequired ? 'منح وصول للملف من Google Drive' : 'اختيار من Google Drive'}</button>
        <label className={secondaryClass + ' cursor-pointer'}>فتح PDF من الجهاز
          <input type="file" className="sr-only" accept="application/pdf,.pdf" onChange={event => {
            const file = event.currentTarget.files?.[0]; if (file) onLocal(file);
          }} />
        </label>
      </div>
    </div>
  </div>;
}
