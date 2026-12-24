import { TrashRecordButton } from '../components/TrashRecordButton';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowRight, Bookmark, Camera, ChevronLeft, ChevronRight, Eye, EyeOff, Maximize, Minimize, Search, X, ZoomIn, ZoomOut, Volume2, VolumeX } from 'lucide-react';
import { getDocument, PDFWorker, PDFDataRangeTransport, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline';
import { useLifeOS } from '../store/LifeOSContext';
import type { BookItem, BookHighlight } from '../types/lifeos';
import { pdfAccess, pdfRange } from '../vault/google';
import { drawPdfCurl } from './pdfCurl';
import { playLifeOsSound } from '../utils/sound';
import { nativeRequest, platform, registerBackHandler } from '../vault/platform';
import { completePageTurn, pageTurnProgress, PDF_CHUNK, PdfSessionBytes } from '../vault/pdfSession';
import { edgeOverscrollDirection, isLandscapeSpread, shouldUseSpreadFit, spreadBounds, spreadEntryX, spreadVisibleSliceX } from './pdfSpread';

const button = 'px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold hover:bg-muted dark:hover:bg-strong disabled:opacity-40';
const panel = 'rounded-2xl bg-surface border border-slate-200 dark:border-slate-800 p-4';
const input = 'w-full rounded-xl bg-inset border border-slate-200 dark:border-slate-800 p-2.5 text-sm';

interface Rect { x: number; y: number; width: number; height: number }
interface Point { x: number; y: number }
type PageTurn = { target: number; direction: number; progress: number; slant?: number; settling?: boolean };
type PageImage = { promise: Promise<HTMLCanvasElement>; cancel?: () => void };

export function PdfReader({ book, localFile, close }: { book: BookItem; localFile?: File; close: () => void }) {
  const { account, settings, updateSettings, updateBook, addBookHighlight, updateBookHighlight, attachmentUrl, convertHighlightToNote, convertHighlightToCard, focusedItemId, clearFocusedItem } = useLifeOS();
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
  const [rangeIssue, setRangeIssue] = useState('');
  const [buffered, setBuffered] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hideToolbar, setHideToolbar] = useState(false);
  const [pageSize, setPageSize] = useState({ width: 1, height: 1 });
  const [autoSpread, setAutoSpread] = useState(true);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  const [turn, setTurn] = useState<PageTurn>();
  const [previewReady, setPreviewReady] = useState(0);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  const stage = useRef<HTMLDivElement>(null);
  const pageFrame = useRef<HTMLDivElement>(null);
  const curl = useRef<HTMLCanvasElement>(null);
  const curlSnapshot = useRef<HTMLCanvasElement | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; view: typeof view; center: Point }>(undefined);
  const pendingEntryEdge = useRef<'right' | 'left'>('right');
  const overscrollRef = useRef(0);
  const edgeTurnStart = useRef<{ x: number; y: number; started: number; direction: number } | undefined>(undefined);
  const isSpreadPage = isLandscapeSpread(pageSize.width, pageSize.height);
  const spreadFitActive = autoSpread && shouldUseSpreadFit(pageSize.width, pageSize.height, viewport.width, viewport.height);
  const spreadFitRef = useRef(spreadFitActive);
  spreadFitRef.current = spreadFitActive;
  const canvas = useRef<HTMLCanvasElement>(null);
  const previewCanvas = useRef<HTMLCanvasElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const renderCache = useRef(new Map<number, PageImage>());
  const animation = useRef<number>(undefined);
  const nativeFullscreen = useRef(false);
  const browserFullscreen = useRef(false);
  const gesture = useRef<{ id: number; x: number; y: number; width: number; started: number; direction?: number; scroll?: HTMLElement; lastY?: number; vertical?: boolean }>(undefined);
  const turnRef = useRef<PageTurn>(undefined);
  const retryRange = useRef<() => void>(undefined);
  const recordedPage = useRef('');
  const start = useRef<Point | undefined>(undefined);
  const fileId = book.driveFileId;
  const resourceKey = book.driveResourceKey;
  const turnSound = settings.pdfPageSound ?? settings.soundEnabled;

  useEffect(() => {
    setFailure('');
    recordedPage.current = '';
    setRangeIssue(''); setBuffered(false); setReadyPage(0);
    setPdf(undefined);
    const abort = new AbortController();
    let session: PdfSessionBytes | undefined;
    let documentTask: ReturnType<typeof getDocument> | undefined;
    let worker: PDFWorker | undefined;
    let workerPort: Worker | undefined;
    const load = async () => {
      if (!localFile && (!account || !fileId)) throw new Error('اربط حساب Google وامنح الوصول إلى ملف PDF');
      const file = { id: fileId!, resourceKey };
      const info = localFile ? { size: localFile.size } : await pdfAccess(account!, file);
      if (abort.signal.aborted) return;
      session = new PdfSessionBytes(info.size, async (begin, end, signal) => localFile
        ? new Uint8Array(await localFile.slice(begin, end).arrayBuffer())
        : pdfRange(account!, file, begin, end, signal));
      const range = new PDFDataRangeTransport(info.size, new Uint8Array(0));
      const pending = new Map<number, number>();
      const active = new Set<number>();
      const requestRange = (begin: number, end: number) => {
        if (active.has(begin) || abort.signal.aborted) return;
        pending.set(begin, end); active.add(begin);
        void session!.read(begin, end).then(bytes => {
          if (abort.signal.aborted) return;
          pending.delete(begin);
          range.onDataRange(begin, bytes);
          if (!pending.size) setRangeIssue('');
        }).catch((reason: Error) => {
          if (!abort.signal.aborted) setRangeIssue(navigator.onLine ? reason.message : 'الاتصال منقطع. الصفحات التي تم تحميلها ما زالت متاحة.');
        }).finally(() => active.delete(begin));
      };
      const warm = () => { if (!localFile) void session!.warm().then(complete => { if (!abort.signal.aborted) setBuffered(complete); }).catch(() => {}); };
      retryRange.current = () => { pending.forEach((end, begin) => requestRange(begin, end)); warm(); };
      range.requestDataRange = requestRange;
      range.abort = () => session?.close();
      workerPort = new PdfWorker();
      worker = PDFWorker.create({ port: workerPort });
      documentTask = getDocument({
        worker, range, length: info.size, rangeChunkSize: PDF_CHUNK, disableAutoFetch: true, disableStream: true,
        useSystemFonts: true,
      });
      const loaded = await documentTask.promise;
      if (!abort.signal.aborted) { setPdf(loaded); warm(); }
    };
    const online = () => retryRange.current?.();
    window.addEventListener('online', online);
    void load().catch(error => { if (!abort.signal.aborted) setFailure(error.message); });
    return () => {
      abort.abort();
      session?.close(); retryRange.current = undefined;
      window.removeEventListener('online', online);
      void (documentTask?.destroy() ?? Promise.resolve()).catch(() => {}).finally(() => {
        worker?.destroy();
        workerPort?.terminate();
      });
    };
  }, [account, fileId, resourceKey, localFile]);

  const updateTurn = useCallback((value?: PageTurn) => { turnRef.current = value; setTurn(value); }, []);

  const renderImage = useCallback((number: number) => {
    const entries = renderCache.current;
    const known = entries.get(number);
    if (known) return known.promise;
    const pending: PageImage = { promise: pdf!.getPage(number).then(async source => {
      if (entries.get(number) !== pending) throw new DOMException('Page disposed', 'AbortError');
      const natural = source.getViewport({ scale: 1 });
      const maxDim = isLandscapeSpread(natural.width, natural.height) ? 2200 : 1600;
      const viewport = source.getViewport({ scale: Math.min(2.4, maxDim / Math.max(natural.width, natural.height)) });
      const image = document.createElement('canvas');
      image.width = Math.ceil(viewport.width); image.height = Math.ceil(viewport.height);
      const drawing = source.render({ canvas: image, viewport });
      pending.cancel = () => drawing.cancel();
      await drawing.promise;
      pending.cancel = undefined;
      return image;
    }).catch(error => {
      if (entries.get(number) === pending) entries.delete(number);
      throw error;
    }) };
    entries.set(number, pending);
    return pending.promise;
  }, [pdf]);

  useEffect(() => {
    const entries = renderCache.current;
    return () => { for (const entry of entries.values()) entry.cancel?.(); entries.clear(); };
  }, [pdf]);

  useEffect(() => {
    if (!pdf || !canvas.current) return;
    const surface = canvas.current;
    const actual = Math.min(pdf.numPages, Math.max(1, page));
    let disposed = false;
    const render = async () => {
      const image = await renderImage(actual);
      if (disposed) return;
      surface.width = image.width; surface.height = image.height;
      surface.getContext('2d')?.drawImage(image, 0, 0);
      setPageSize({ width: image.width, height: image.height }); setReadyPage(actual); setPageText('');
      updateTurn(); setPreviewReady(0);
      if (page !== actual) setPage(actual);
      const entries = renderCache.current;
      for (const [number, entry] of entries) {
        if (Math.abs(number - actual) > 1) { entry.cancel?.(); entries.delete(number); }
      }
      for (const number of [actual - 1, actual + 1]) {
        if (number >= 1 && number <= pdf.numPages) void renderImage(number).catch(() => {});
      }
      const text = await (await pdf.getPage(actual)).getTextContent();
      if (!disposed) setPageText(text.items.map(item => 'str' in item ? item.str : '').join(' '));
    };
    void render().catch((error: Error) => {
      if (!disposed && !['RenderingCancelledException', 'AbortError'].includes(error.name)) setFailure(error.message);
    });
    return () => { disposed = true; };
  }, [pdf, page, renderImage, updateTurn]);

  const previewTarget = turn?.target;
  const previewDirection = turn?.direction ?? 1;
  useEffect(() => {
    if (!pdf || !previewTarget) return;
    let disposed = false;
    void renderImage(previewTarget).then(image => {
      const surface = previewCanvas.current;
      if (disposed || !surface) return;
      const spreadTarget = autoSpread && shouldUseSpreadFit(image.width, image.height, viewport.width, viewport.height);
      if (spreadTarget) {
        const halfW = Math.ceil(image.width / 2);
        const sx = previewDirection >= 0 ? image.width - halfW : 0;
        surface.width = halfW;
        surface.height = image.height;
        surface.getContext('2d')?.drawImage(image, sx, 0, halfW, image.height, 0, 0, halfW, image.height);
      } else {
        surface.width = image.width;
        surface.height = image.height;
        surface.getContext('2d')?.drawImage(image, 0, 0);
      }
      setPreviewReady(previewTarget);
    }).catch(() => {});
    return () => { disposed = true; };
  }, [pdf, previewTarget, previewDirection, autoSpread, viewport.width, viewport.height, renderImage]);

  useEffect(() => {
    if (!pdf || !readyPage) return;
    const marker = book.id + ':' + readyPage + ':' + pdf.numPages;
    if (recordedPage.current === marker) return;
    recordedPage.current = marker;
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
    window.cancelAnimationFrame(animation.current ?? 0);
    updateTurn(); setPreviewReady(0);
    setPage(Math.min(pdf?.numPages ?? 1, Math.max(1, value)));
    setCrop(undefined);
    setCropMode(false);
  };

  const reducedMotion = () => settings.reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settle = (current: PageTurn, complete: boolean, play = true) => {
    if (complete && play) playLifeOsSound('paper', turnSound);
    if (reducedMotion()) { if (complete) jump(current.target); else updateTurn(); return; }
    window.cancelAnimationFrame(animation.current ?? 0);
    const from = current.progress;
    const to = complete ? 1 : 0;
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 280);
      updateTurn({ ...current, settling: true, progress: from + (to - from) * (1 - (1 - t) ** 3) });
      if (t < 1) animation.current = requestAnimationFrame(step);
      else if (complete) { setPage(current.target); setCrop(undefined); setCropMode(false); }
      else { updateTurn(); setPreviewReady(0); }
    };
    updateTurn({ ...current, settling: true });
    animation.current = requestAnimationFrame(step);
  };

  const turnBy = (direction: number) => {
    if (!pdf || !readyPage || turnRef.current || page !== readyPage) return;
    const target = readyPage + direction;
    if (target < 1 || target > pdf.numPages) return;
    pendingEntryEdge.current = direction >= 0 ? 'right' : 'left';
    playLifeOsSound('paper', turnSound);
    if (reducedMotion()) {
      jump(target);
      return;
    }
    const next = { target, direction, progress: 0 };
    updateTurn(next);
    void renderImage(target).then(() => {
      if (turnRef.current !== next) return;
      animation.current = requestAnimationFrame(() => {
        if (turnRef.current === next) settle(next, true, false);
      });
    }).catch(() => { if (turnRef.current === next) updateTurn(); });
  };

  const applyView = useCallback((scale: number, x: number, y: number) => {
    const element = stage.current;
    if (!element) return;
    const frame = pageFrame.current;
    const frameW = frame?.clientWidth || element.clientWidth;
    const frameH = frame?.clientHeight || element.clientHeight;
    const zoom = Math.max(1, Math.min(4, scale));
    const { boundX, boundY } = spreadBounds(element.clientWidth, element.clientHeight, zoom, spreadFitRef.current, frameW, frameH);
    const next = { scale: zoom, x: Math.max(-boundX, Math.min(boundX, x)), y: Math.max(-boundY, Math.min(boundY, y)) };
    viewRef.current = next;
    setView(next);
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useLayoutEffect(() => {
    if (!readyPage || !stage.current) return;
    const keepScale = Math.max(1, Math.min(4, viewRef.current.scale));
    const frameW = pageFrame.current?.clientWidth || stage.current.clientWidth;
    const frameH = pageFrame.current?.clientHeight || stage.current.clientHeight;
    const { boundX, boundY } = spreadBounds(stage.current.clientWidth, stage.current.clientHeight, keepScale, spreadFitActive, frameW, frameH);
    const startX = spreadFitActive
      ? spreadEntryX(stage.current.clientWidth, keepScale, true, pendingEntryEdge.current, frameW)
      : Math.max(-boundX, Math.min(boundX, viewRef.current.x));
    const startY = keepScale > 1 ? boundY : 0;
    const next = { scale: keepScale, x: startX, y: startY };
    viewRef.current = next;
    setView(next);
  }, [readyPage, spreadFitActive, viewport.width, viewport.height, fullscreen]);

  const zoomBy = (factor: number) => {
    const previous = viewRef.current;
    applyView(previous.scale * factor, previous.x * factor, previous.y * factor);
  };

  const pair = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    } : undefined;
  };

  const beginSwipe = (event: PointerEvent<HTMLDivElement>) => {
    if (cropMode || !pdf || !readyPage || page !== readyPage || event.button !== 0 || turnRef.current?.settling) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    const two = pair();
    if (two) {
      gesture.current = undefined;
      updateTurn();
      pinch.current = { ...two, view: viewRef.current };
      return;
    }
    let scroll = event.currentTarget.parentElement;
    while (scroll && !/(auto|scroll)/.test(getComputedStyle(scroll).overflowY)) scroll = scroll.parentElement;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, width: bounds.width,
      started: event.timeStamp, scroll: scroll ?? document.scrollingElement as HTMLElement, lastY: event.clientY };
  };

  const trackSwipe = (event: PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(event.pointerId);
    if (!before || !pdf) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const two = pair();
    const zoom = pinch.current;
    if (two && zoom) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const ratio = Math.max(1, Math.min(4, zoom.view.scale * two.distance / Math.max(1, zoom.distance))) / zoom.view.scale;
      const ax = zoom.center.x - bounds.left - bounds.width / 2;
      const ay = zoom.center.y - bounds.top - bounds.height / 2;
      applyView(zoom.view.scale * ratio, zoom.view.x * ratio + ax * (1 - ratio) + two.center.x - zoom.center.x,
        zoom.view.y * ratio + ay * (1 - ratio) + two.center.y - zoom.center.y);
      return;
    }
    const position = viewRef.current;
    if (position.scale > 1 || spreadFitRef.current) {
      const stepDx = event.clientX - before.x;
      const stepDy = event.clientY - before.y;
      const element = stage.current;
      const frame = pageFrame.current;
      const frameW = frame?.clientWidth || element?.clientWidth || 1;
      const frameH = frame?.clientHeight || element?.clientHeight || 1;
      const { boundX, boundY } = element
        ? spreadBounds(element.clientWidth, element.clientHeight, position.scale, spreadFitRef.current, frameW, frameH)
        : { boundX: 0, boundY: 0 };
      const edgeTurn = edgeTurnStart.current;
      if (edgeTurn) {
        const dx = event.clientX - edgeTurn.x;
        const dy = event.clientY - edgeTurn.y;
        const dist = Math.max(0, dx * edgeTurn.direction);
        if (dist <= 0) {
          edgeTurnStart.current = undefined;
          updateTurn();
          applyView(position.scale, position.x + stepDx, position.y + stepDy);
        } else {
          const progress = reducedMotion() ? 0 : pageTurnProgress(dist, frameW);
          const slant = Math.max(-0.4, Math.min(0.4, (dy / frameW) * edgeTurn.direction));
          updateTurn({ target: readyPage + edgeTurn.direction, direction: edgeTurn.direction, progress, slant });
        }
        return;
      }
      const edgeDir = edgeOverscrollDirection(position.x, boundX, stepDx);
      if (edgeDir !== 0 && Math.abs(stepDx) >= Math.abs(stepDy) * 0.8) {
        if (readyPage + edgeDir >= 1 && readyPage + edgeDir <= pdf.numPages) {
          pendingEntryEdge.current = edgeDir > 0 ? 'right' : 'left';
          edgeTurnStart.current = { x: before.x, y: before.y, started: event.timeStamp, direction: edgeDir };
          const progress = reducedMotion() ? 0 : pageTurnProgress(Math.abs(stepDx), frameW);
          updateTurn({ target: readyPage + edgeDir, direction: edgeDir, progress, slant: 0 });
        } else {
          overscrollRef.current += stepDx;
        }
      } else {
        overscrollRef.current = 0;
        if (boundY <= 0 && Math.abs(stepDy) > Math.abs(stepDx) * 1.4 && event.pointerType === 'touch') {
          gesture.current?.scroll?.scrollBy(0, -stepDy);
        } else {
          applyView(position.scale, position.x + stepDx, position.y + stepDy);
        }
      }
      return;
    }
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (!active.direction && event.pointerType === 'touch' && (active.vertical || Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx))) {
      active.vertical = true;
      active.scroll?.scrollBy(0, (active.lastY ?? active.y) - event.clientY);
      active.lastY = event.clientY;
      return;
    }
    if (!active.direction) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < 1.2 * Math.abs(dy)) return;
      const direction = Math.sign(dx);
      if (readyPage + direction < 1 || readyPage + direction > pdf.numPages) return;
      active.direction = direction;
    }
    const progress = reducedMotion() ? 0 : pageTurnProgress(Math.max(0, dx * active.direction), active.width);
    const slant = Math.max(-0.4, Math.min(0.4, dy / active.width * active.direction));
    updateTurn({ target: readyPage + active.direction, direction: active.direction, progress, slant });
  };

  const endSwipe = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = undefined;
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    gesture.current = undefined;
    const edgeTurn = edgeTurnStart.current;
    edgeTurnStart.current = undefined;
    if (edgeTurn && turnRef.current) {
      const frameW = pageFrame.current?.clientWidth || active.width;
      const distance = Math.max(0, (event.clientX - edgeTurn.x) * edgeTurn.direction);
      settle(turnRef.current, !cancelled && completePageTurn(distance, frameW, event.timeStamp - edgeTurn.started));
      return;
    }
    const overscroll = overscrollRef.current;
    overscrollRef.current = 0;
    if (!cancelled && (viewRef.current.scale > 1 || spreadFitRef.current) && Math.abs(overscroll) >= Math.max(55, active.width * 0.16)) {
      const direction = Math.sign(overscroll);
      turnBy(direction);
      return;
    }
    if (!active.direction || !turnRef.current) return;
    const distance = Math.max(0, (event.clientX - active.x) * active.direction);
    settle(turnRef.current, !cancelled && completePageTurn(distance, active.width, event.timeStamp - active.started));
  };

  const changeFullscreen = (active: boolean) => {
    setFullscreen(active);
    if (!active) setHideToolbar(false);
    if (active) setCropMode(false);
    if (platform !== 'Web') {
      nativeFullscreen.current = active;
      void nativeRequest('system.fullscreen', { active }).catch(() => {});
    } else if (active && reader.current?.requestFullscreen && document.fullscreenEnabled) {
      void reader.current.requestFullscreen().then(() => { browserFullscreen.current = true; }).catch(() => {});
    } else if (!active && document.fullscreenElement === reader.current) void document.exitFullscreen().catch(() => {});
  };

  useEffect(() => {
    const screen = reader.current;
    const onFullscreen = () => {
      if (document.fullscreenElement === screen) browserFullscreen.current = true;
      else if (browserFullscreen.current) { browserFullscreen.current = false; setFullscreen(false); }
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen);
      if (nativeFullscreen.current) void nativeRequest('system.fullscreen', { active: false }).catch(() => {});
      if (screen && document.fullscreenElement === screen) void document.exitFullscreen().catch(() => {});
      window.cancelAnimationFrame(animation.current ?? 0);
    };
  }, []);

  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [fullscreen]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && fullscreen) { changeFullscreen(false); return; }
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable="true"],dialog'))) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turnBy(event.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  useEffect(() => registerBackHandler(() => {
    if (fullscreen && hideToolbar) { setHideToolbar(false); return true; }
    if (fullscreen) { changeFullscreen(false); return true; }
    close();
    return true;
  }), [fullscreen, hideToolbar, close]);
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
  const visibleTurn = turn && previewReady === turn.target && !reducedMotion() ? turn : undefined;
  const folds = visibleTurn?.progress ?? 0;
  useLayoutEffect(() => {
    if (visibleTurn && curl.current && canvas.current) {
      if (spreadFitActive) {
        const src = canvas.current;
        const halfW = Math.ceil(src.width / 2);
        const frameW = pageFrame.current?.clientWidth || stage.current?.clientWidth || 1;
        const stageW = stage.current?.clientWidth || frameW;
        const { boundX } = spreadBounds(stageW, 0, viewRef.current.scale, true, frameW, 0);
        const sx = spreadVisibleSliceX(src.width, viewRef.current.x, boundX);
        const snap = (curlSnapshot.current ??= document.createElement('canvas'));
        if (snap.width !== halfW) snap.width = halfW;
        if (snap.height !== src.height) snap.height = src.height;
        snap.getContext('2d')?.drawImage(src, sx, 0, halfW, src.height, 0, 0, halfW, src.height);
        drawPdfCurl(curl.current, snap, visibleTurn.progress, visibleTurn.direction, visibleTurn.slant ?? 0);
      } else {
        drawPdfCurl(curl.current, canvas.current, visibleTurn.progress, visibleTurn.direction, visibleTurn.slant ?? 0);
      }
    }
  }, [visibleTurn, spreadFitActive]);

  const frameRatio = (spreadFitActive ? pageSize.width / 2 : pageSize.width) / Math.max(1, pageSize.height);

  return (
    <div ref={reader} className={fullscreen ? 'fixed inset-0 z-[80] flex flex-col h-dvh w-full overflow-hidden bg-canvas text-slate-900 dark:text-slate-100' : 'space-y-4'}>
      {fullscreen && hideToolbar && (
        <button
          type="button"
          onClick={() => setHideToolbar(false)}
          aria-label="إظهار شريط القراءة"
          className="fixed top-2.5 left-2.5 z-[90] inline-flex items-center justify-center size-9 rounded-full bg-slate-950/55 hover:bg-slate-950/80 text-white backdrop-blur-md shadow-md transition"
        >
          <Eye className="size-4" />
        </button>
      )}
      {(!fullscreen || !hideToolbar) && (
      <div className={fullscreen
        ? 'shrink-0 z-10 bg-surface border-b border-slate-200 dark:border-slate-800 p-2 sm:px-4 flex flex-wrap items-center justify-between gap-2'
        : panel + ' flex flex-wrap items-center justify-between gap-3'}>
        <button className={button} onClick={close}><ArrowRight className="size-4 inline" /> المكتبة</button>
        <h1 className="font-bold text-base min-w-0 truncate max-w-[45vw]">{book.title}</h1>
        <div className="flex flex-wrap items-center gap-1 sm:gap-2" dir="ltr">
          <button className={button} aria-label="الصفحة السابقة" disabled={readyPage <= 1} onClick={() => turnBy(-1)}><ChevronLeft className="size-4" /></button>
          <input aria-label="رقم الصفحة" className="w-16 text-center bg-transparent text-sm" type="number"
            min={1} max={pdf?.numPages ?? 1} value={page} onChange={event => jump(Number(event.target.value) || 1)} />
          <span className="text-xs">/ {pdf?.numPages ?? '…'}</span>
          <button className={button} aria-label="الصفحة التالية" disabled={!readyPage || !pdf || readyPage >= pdf.numPages} onClick={() => turnBy(1)}><ChevronRight className="size-4" /></button>
          {platform !== 'Android' && (
            <>
              <button className={button} aria-label="تصغير" disabled={view.scale <= 1} onClick={() => zoomBy(1 / 1.25)}><ZoomOut className="size-4" /></button>
              <button className={button} aria-label="إعادة حجم الصفحة" onClick={() => applyView(1, 0, 0)}>{Math.round(view.scale * 100)}%</button>
              <button className={button} aria-label="تكبير" disabled={view.scale >= 4 || !readyPage || cropMode} onClick={() => zoomBy(1.25)}><ZoomIn className="size-4" /></button>
            </>
          )}
          {platform === 'Android' && view.scale > 1.02 && (
            <button className={button} aria-label="إعادة حجم الصفحة" onClick={() => applyView(1, 0, 0)}>{Math.round(view.scale * 100)}%</button>
          )}
          <button className={button} aria-label="صوت تقليب الصفحة" aria-pressed={turnSound} onClick={() => updateSettings({ pdfPageSound: !turnSound })}>
            {turnSound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          {isSpreadPage && (
            <button
              type="button"
              className={button}
              aria-pressed={autoSpread}
              onClick={() => setAutoSpread(prev => !prev)}
            >
              {autoSpread ? 'صفحتين: مكبّر' : 'صفحتين: كامل'}
            </button>
          )}
          {fullscreen && (
            <button
              className={button}
              type="button"
              aria-label="إخفاء الشريط العلوي"
              onClick={() => setHideToolbar(true)}
            >
              <EyeOff className="size-4 inline" />
            </button>
          )}
          <button className={button} type="button" aria-label={fullscreen ? 'الخروج من ملء الشاشة' : 'القراءة بملء الشاشة'} aria-pressed={fullscreen} onClick={() => changeFullscreen(!fullscreen)}>
            {fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </button>
        </div>
      </div>
      )}
      {failure && <p role="alert" className={panel + ' text-rose-500 text-sm'}>{failure}</p>}
      {rangeIssue && <div role="status" className="flex flex-wrap items-center justify-center gap-2 bg-amber-500/10 text-amber-800 dark:text-amber-200 p-2 text-xs">
        <span>{rangeIssue}</span><button type="button" className="underline" onClick={() => retryRange.current?.()}>أعد التحميل</button>
      </div>}
      {!failure && !readyPage && <p className="text-sm text-slate-500">جارٍ تحميل الصفحة…</p>}
      <div className={fullscreen ? 'flex-1 min-h-0 flex flex-col px-1.5 py-1.5 overflow-hidden' : 'grid grid-cols-1 xl:grid-cols-12 gap-4 items-start'}>
        <section className={fullscreen ? 'flex-1 min-h-0 flex flex-col' : panel + ' xl:col-span-8 space-y-3'}>
          {!fullscreen && <div className="flex flex-wrap items-center gap-2">
            <button className={button} disabled={!readyPage || Boolean(editId)} onClick={() => { applyView(1, 0, 0); setCropMode(!cropMode); setCrop(undefined); }}><Camera className="size-4 inline" /> اقتصاص الصفحة</button>
            <button className={button} disabled={!readyPage} onClick={() => updateBook(book.id, {
              bookmarks: book.bookmarks.includes(readyPage) ? book.bookmarks.filter(value => value !== readyPage) : [...book.bookmarks, readyPage],
            })}><Bookmark className="size-4 inline" /> {book.bookmarks.includes(readyPage) ? 'إزالة الإشارة' : 'إشارة للصفحة'}</button>
            {book.bookmarks.map(value => <button key={value} className={button} onClick={() => jump(value)}>ص {value}</button>)}
            {!localFile && buffered && <span className="text-xs text-slate-500 dark:text-slate-400" role="status">الكتاب جاهز للقراءة مؤقتًا أثناء فتحه</span>}
          </div>}
          {cropMode && <p className="text-xs text-slate-500">اسحب على الصفحة لتحديد الجزء المطلوب ثم احفظ القصاصة.</p>}
          <div
            ref={stage}
            className={`pdf-page-stage relative mx-auto max-w-full overflow-hidden touch-none flex items-center justify-center ${fullscreen ? 'flex-1 min-h-0 w-full' : ''}`}
            dir="ltr"
            data-turn-progress={folds.toFixed(3)}
            style={fullscreen ? undefined : {
              width: !readyPage ? 1 : spreadFitActive ? '100%' : pageSize.width,
              height: !readyPage ? 1 : view.scale > 1 ? 'min(calc(100dvh - 8.5rem), 760px)' : undefined,
              aspectRatio: !readyPage || view.scale > 1 ? undefined : `${frameRatio}`,
            }}
            onPointerDown={beginSwipe}
            onPointerMove={trackSwipe}
            onPointerUp={endSwipe}
            onPointerCancel={event => endSwipe(event, true)}
          >
            <div
              ref={pageFrame}
              className="relative max-h-full max-w-full shrink-0"
              style={{
                aspectRatio: `${frameRatio}`,
                width: !readyPage ? 1 : fullscreen
                  ? `min(100%, calc((100dvh - 6.5rem) * ${frameRatio}))`
                  : view.scale > 1
                    ? `min(100%, calc((100dvh - 8.5rem) * ${frameRatio}))`
                    : '100%',
              }}
            >
              <canvas
                className="absolute inset-0 size-full object-contain bg-white rounded-sm"
                ref={previewCanvas}
                aria-hidden="true"
                style={{
                  visibility: visibleTurn ? 'visible' : 'hidden',
                  transform: !spreadFitActive && view.scale > 1 ? `translate(${view.x}px, ${view.y}px) scale(${view.scale})` : undefined,
                }}
              />
              <div
                className={spreadFitActive ? 'absolute top-0 bottom-0 -left-1/2 w-[200%]' : 'absolute inset-0'}
                style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
              >
                <canvas
                  className="absolute inset-0 size-full bg-white rounded-sm"
                  ref={canvas}
                  aria-label="صفحة PDF"
                  style={{ visibility: visibleTurn ? 'hidden' : 'visible' }}
                />
              </div>
              <canvas
                className="absolute inset-0 size-full pointer-events-none"
                ref={curl}
                aria-hidden="true"
                style={{
                  visibility: visibleTurn ? 'visible' : 'hidden',
                  transform: !spreadFitActive && view.scale > 1 ? `translate(${view.x}px, ${view.y}px) scale(${view.scale})` : undefined,
                }}
              />
              {cropMode && <div aria-label="تحديد جزء من الصفحة" className="absolute inset-0 cursor-crosshair touch-none"
                onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); start.current = point(event); setCrop(undefined); }}
                onPointerMove={move} onPointerUp={event => { move(event); start.current = undefined; }}
                onPointerCancel={() => { start.current = undefined; setCrop(undefined); }}>
                {crop && <div className="absolute border-2 border-sky-500 bg-sky-500/15 pointer-events-none" style={{
                  left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%`,
                }} />}
              </div>}
            </div>
          </div>
          {!fullscreen && pageText && <details className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <summary>نص الصفحة للاقتباس</summary><p dir="auto" className="mt-2 select-text whitespace-pre-wrap" onMouseUp={() => {
              const selected = window.getSelection()?.toString().trim();
              if (selected) setQuote(selected);
            }}>{pageText}</p>
          </details>}
        </section>
        {!fullscreen && <section className={panel + ' xl:col-span-4 space-y-3'}>
          <h2 className="text-sm font-bold">ملاحظات واقتباسات الكتاب</h2>
          {saveError && <p role="alert" className="text-xs text-rose-500">{saveError}</p>}
          <div className="relative"><Search className="absolute right-2 top-3 size-4 text-slate-500" /><input className={input + ' pr-8'} placeholder="بحث في الملاحظات" value={search} onChange={event => setSearch(event.target.value)} /></div>
          <textarea className={input} placeholder="الاقتباس" value={quote} onChange={event => setQuote(event.target.value)} />
          <textarea className={input} placeholder="تعليق Markdown" value={note} onChange={event => setNote(event.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={!readyPage || !quote.trim() && !note.trim() && !crop} onClick={save}>{editId ? 'حفظ التعديل' : crop ? 'حفظ القصاصة والملاحظة' : 'حفظ الملاحظة'}</button>
            {editId && <TrashRecordButton kind="readingNotes" bookId={book.id} id={editId} label="ملاحظة القراءة" text="نقل للسلة"
              after={() => { setEditId(undefined); setQuote(''); setNote(''); }} />}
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
        </section>}
      </div>
    </div>
  );
}
