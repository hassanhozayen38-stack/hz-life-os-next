import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight, Bookmark, Camera, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { getDocument, PDFWorker, PDFDataRangeTransport, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline';
import { useLifeOS } from '../store/LifeOSContext';
import type { BookItem, BookHighlight } from '../types/lifeos';
import { pdfAccess, pdfRange } from '../vault/google';
import { platform } from '../vault/platform';

const button = 'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40';
const panel = 'rounded-2xl bg-white dark:bg-[#11192C] border border-slate-200 dark:border-slate-800 p-4';
const input = 'w-full rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800 p-2.5 text-sm';

interface Rect { x: number; y: number; width: number; height: number }
interface Point { x: number; y: number }

export function PdfReader({ book, localFile, close }: { book: BookItem; localFile?: File; close: () => void }) {
  const { account, updateBook, addBookHighlight, updateBookHighlight, attachmentUrl, convertHighlightToNote, convertHighlightToCard, focusedItemId, clearFocusedItem } = useLifeOS();
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(Math.max(1, book.currentPage));
  const [failure, setFailure] = useState('');
  const [quote, setQuote] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [saveError, setSaveError] = useState('');
  const [editId, setEditId] = useState<string>();
  const [cropMode, setCropMode] = useState(false);
  const [crop, setCrop] = useState<Rect>();
  const [pageText, setPageText] = useState('');
  const [readyPage, setReadyPage] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef<Point | undefined>(undefined);
  const fileId = book.driveFileId;

  useEffect(() => {
    setFailure('');
    setPdf(undefined);
    const abort = new AbortController();
    let documentTask: ReturnType<typeof getDocument> | undefined;
    let worker: PDFWorker | undefined;
    let workerPort: Worker | undefined;
    const load = async () => {
      if (!localFile && (!account || !fileId)) throw new Error('اربط حساب Google وامنح الوصول إلى ملف PDF');
      let info = localFile ? { size: localFile.size, token: '' } : await pdfAccess(account!, fileId!);
      if (abort.signal.aborted) return;
      const range = new PDFDataRangeTransport(info.size, new Uint8Array(0));
      range.requestDataRange = (begin, end) => {
        const loadBytes = async () => {
          if (localFile) return new Uint8Array(await localFile.slice(begin, end).arrayBuffer());
          if (platform === 'Web') return pdfRange(account!, fileId!, begin, end);
          const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId!) + '?alt=media';
          const request = () => fetch(url, {
            headers: { Authorization: 'Bearer ' + info.token, Range: `bytes=${begin}-${end - 1}` },
            cache: 'no-store', signal: abort.signal,
          });
          let response = await request();
          if (response.status === 401) { info = await pdfAccess(account!, fileId!); response = await request(); }
          if (response.status !== 206) throw new Error('تعذر جلب جزء ملف PDF من Drive (' + response.status + ')');
          const bytes = new Uint8Array(await response.arrayBuffer());
          if (bytes.byteLength !== end - begin) throw new Error('الجزء المستلم من PDF غير مكتمل');
          return bytes;
        };
        void loadBytes().then(bytes => {
          if (!abort.signal.aborted) range.onDataRange(begin, bytes);
        }).catch(error => {
          if (!abort.signal.aborted) setFailure(error.message);
          void documentTask?.destroy();
        });
      };
      range.abort = () => abort.abort();
      workerPort = new PdfWorker();
      worker = PDFWorker.create({ port: workerPort });
      documentTask = getDocument({
        worker, range, length: info.size, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true,
        useSystemFonts: true,
      });
      const loaded = await documentTask.promise;
      if (!abort.signal.aborted) setPdf(loaded);
    };
    void load().catch(error => { if (!abort.signal.aborted) setFailure(error.message); });
    return () => {
      abort.abort();
      void (documentTask?.destroy() ?? Promise.resolve()).catch(() => {}).finally(() => {
        worker?.destroy();
        workerPort?.terminate();
      });
    };
  }, [account, fileId, localFile]);

  useEffect(() => {
    if (!pdf || !canvas.current) return;
    const surface = canvas.current;
    const actual = Math.min(pdf.numPages, Math.max(1, page));
    let disposed = false;
    let rendering: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | undefined;
    setReadyPage(0);
    const render = async () => {
      const current = await pdf.getPage(actual);
      if (disposed) return;
      const natural = current.getViewport({ scale: 1 });
      const viewport = current.getViewport({ scale: Math.min(2, 1400 / natural.width) });
      surface.height = Math.ceil(viewport.height);
      surface.width = Math.ceil(viewport.width);
      rendering = current.render({ canvas: surface, viewport });
      await rendering.promise;
      if (disposed) return;
      setReadyPage(actual);
      const text = await current.getTextContent();
      if (!disposed) setPageText(text.items.map(item => 'str' in item ? item.str : '').join(' '));
    };
    void render().catch(error => { if (!disposed && error.name !== 'RenderingCancelledException') setFailure(error.message); });
    return () => { disposed = true; rendering?.cancel(); };
  }, [pdf, page]);

  useEffect(() => {
    if (!pdf || !readyPage) return;
    if (book.currentPage === readyPage && book.totalPages === pdf.numPages) return;
    updateBook(book.id, { currentPage: readyPage, furthestPage: Math.max(book.furthestPage, readyPage), totalPages: pdf.numPages, lastReadAt: new Date().toISOString(),
      status: book.status === 'want' ? 'reading' : book.status });
  }, [book.id, book.currentPage, book.furthestPage, book.totalPages, book.status, pdf, readyPage, updateBook]);

  useEffect(() => {
    if (!focusedItemId || !focusedItemId.startsWith(book.id + ':')) return;
    const target = Number(focusedItemId.split(':').at(-1));
    if (target > 0) setPage(target);
    clearFocusedItem();
  }, [book.id, focusedItemId, clearFocusedItem]);

  const jump = (value: number) => {
    setPage(Math.min(pdf?.numPages ?? 1, Math.max(1, value)));
    setCrop(undefined);
    setCropMode(false);
  };
  const point = (event: PointerEvent<HTMLElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)) };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    if (!start.current) return;
    const current = point(event);
    setCrop({ x: Math.min(start.current.x, current.x), y: Math.min(start.current.y, current.y),
      width: Math.abs(start.current.x - current.x), height: Math.abs(start.current.y - current.y) });
  };
  const edit = (highlight: BookHighlight) => {
    setEditId(highlight.id);
    setQuote(highlight.quote);
    setNote(highlight.note ?? '');
  };
  const save = () => {
    const surface = canvas.current;
    let attachment: string | undefined;
    if (crop && surface && crop.width > 0.005 && crop.height > 0.005) {
      const copy = document.createElement('canvas');
      const width = Math.ceil(crop.width * surface.width);
      const height = Math.ceil(crop.height * surface.height);
      const scale = Math.min(1, 1600 / Math.max(width, height));
      copy.width = Math.max(1, Math.round(width * scale));
      copy.height = Math.max(1, Math.round(height * scale));
      copy.getContext('2d')?.drawImage(surface, crop.x * surface.width, crop.y * surface.height,
        width, height, 0, 0, copy.width, copy.height);
      attachment = copy.toDataURL('image/jpeg', 0.86);
    }
    try {
      if (editId) updateBookHighlight(book.id, editId, { quote: quote.trim(), note: note.trim() });
      else if (attachment || quote.trim() || note.trim()) addBookHighlight(book.id, {
        page: readyPage, chapter: 'PDF', quote: quote.trim(), note: note.trim(), attachment, crop: attachment ? crop : undefined,
      });
    } catch (reason) {
      setSaveError((reason as Error).message);
      return;
    }
    setSaveError('');
    setQuote(''); setNote(''); setEditId(undefined); setCrop(undefined); setCropMode(false);
  };
  const notes = book.highlights.filter(item => !search || [item.quote, item.note, String(item.page)].some(text => text?.toLowerCase().includes(search.toLowerCase())));

  return (
    <div className="space-y-4">
      <div className={panel + ' flex flex-wrap items-center justify-between gap-3'}>
        <button className={button} onClick={close}><ArrowRight className="size-4 inline" /> المكتبة</button>
        <h1 className="font-bold text-base">{book.title}</h1>
        <div className="flex items-center gap-2" dir="ltr">
          <button className={button} aria-label="الصفحة السابقة" disabled={page <= 1} onClick={() => jump(page - 1)}><ChevronLeft className="size-4" /></button>
          <input aria-label="رقم الصفحة" className="w-16 text-center bg-transparent text-sm" type="number"
            min={1} max={pdf?.numPages ?? 1} value={page} onChange={event => jump(Number(event.target.value) || 1)} />
          <span className="text-xs">/ {pdf?.numPages ?? '…'}</span>
          <button className={button} aria-label="الصفحة التالية" disabled={!pdf || page >= pdf.numPages} onClick={() => jump(page + 1)}><ChevronRight className="size-4" /></button>
        </div>
      </div>
      {failure && <p role="alert" className={panel + ' text-rose-500 text-sm'}>{failure}</p>}
      {!failure && !readyPage && <p className="text-sm text-slate-500">جارٍ تحميل الصفحة…</p>}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <section className={panel + ' xl:col-span-8 space-y-3'}>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={!readyPage || Boolean(editId)} onClick={() => { setCropMode(!cropMode); setCrop(undefined); }}><Camera className="size-4 inline" /> اقتصاص الصفحة</button>
            <button className={button} disabled={!readyPage} onClick={() => updateBook(book.id, {
              bookmarks: book.bookmarks.includes(readyPage) ? book.bookmarks.filter(value => value !== readyPage) : [...book.bookmarks, readyPage],
            })}><Bookmark className="size-4 inline" /> {book.bookmarks.includes(readyPage) ? 'إزالة الإشارة' : 'إشارة للصفحة'}</button>
            {book.bookmarks.map(value => <button key={value} className={button} onClick={() => jump(value)}>ص {value}</button>)}
          </div>
          {cropMode && <p className="text-xs text-slate-500">اسحب على الصفحة لتحديد الجزء المطلوب ثم احفظ القصاصة.</p>}
          <div className="relative w-fit mx-auto max-w-full" dir="ltr">
            <canvas className="block max-w-full bg-white rounded-sm" ref={canvas} aria-label="صفحة PDF" />
            {cropMode && <div aria-label="تحديد جزء من الصفحة" className="absolute inset-0 cursor-crosshair touch-none"
              onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); start.current = point(event); setCrop(undefined); }}
              onPointerMove={move} onPointerUp={event => { move(event); start.current = undefined; }}
              onPointerCancel={() => { start.current = undefined; setCrop(undefined); }}>
              {crop && <div className="absolute border-2 border-sky-500 bg-sky-500/15 pointer-events-none" style={{
                left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%`,
              }} />}
            </div>}
          </div>
          {pageText && <details className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <summary>نص الصفحة للاقتباس</summary><p dir="auto" className="mt-2 select-text whitespace-pre-wrap" onMouseUp={() => {
              const selected = window.getSelection()?.toString().trim();
              if (selected) setQuote(selected);
            }}>{pageText}</p>
          </details>}
        </section>
        <section className={panel + ' xl:col-span-4 space-y-3'}>
          <h2 className="text-sm font-bold">ملاحظات واقتباسات الكتاب</h2>
          {saveError && <p role="alert" className="text-xs text-rose-500">{saveError}</p>}
          <div className="relative"><Search className="absolute right-2 top-3 size-4 text-slate-500" /><input className={input + ' pr-8'} placeholder="بحث في الملاحظات" value={search} onChange={event => setSearch(event.target.value)} /></div>
          <textarea className={input} placeholder="الاقتباس" value={quote} onChange={event => setQuote(event.target.value)} />
          <textarea className={input} placeholder="تعليق Markdown" value={note} onChange={event => setNote(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={!readyPage || !quote.trim() && !note.trim() && !crop} onClick={save}>{editId ? 'حفظ التعديل' : crop ? 'حفظ القصاصة والملاحظة' : 'حفظ الملاحظة'}</button>
            {editId && <button className={button} aria-label="إلغاء التعديل" onClick={() => { setEditId(undefined); setQuote(''); setNote(''); }}><X className="size-4" /></button>}
          </div>
          {notes.map(item => <article key={item.id} className="space-y-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
            <button className="text-sky-500 font-bold" onClick={() => jump(item.page)}>انتقال إلى ص {item.page}</button>
            {attachmentUrl(item.attachment) && <img className="rounded max-h-60" src={attachmentUrl(item.attachment)} alt="قصاصة من PDF" />}
            {item.quote && <blockquote dir="auto">{item.quote}</blockquote>}
            {item.note && <p dir="auto" className="whitespace-pre-wrap">{item.note}</p>}
            <div className="flex flex-wrap gap-2">
              <button className={button} onClick={() => edit(item)}>تعديل</button>
              <button className={button} onClick={() => convertHighlightToNote(book.id, item.id)}>إرسال إلى المعرفة</button>
              <button className={button} onClick={() => convertHighlightToCard(book.id, item.id)}>بطاقة مراجعة</button>
            </div>
          </article>)}
        </section>
      </div>
    </div>
  );
}
