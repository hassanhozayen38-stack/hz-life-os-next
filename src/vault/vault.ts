import { useCallback, useMemo, useSyncExternalStore, type SetStateAction } from 'react';
import { decodeRecord, encodeRecord, indexFiles, sameFile, type Collection, type RecordData, type VaultFile } from './markdown';
import type { BookHighlight, BookItem } from '../types/lifeos';

export interface Conflict {
  key: string;
  local?: VaultFile;
  external?: VaultFile;
}

interface VaultSnapshot {
  files: VaultFile[];
  baselines: Record<string, VaultFile[]>;
  conflicts: Conflict[];
  trash: VaultFile[];
}

export interface VaultTarget {
  list(): Promise<VaultFile[]>;
  write(changes: Array<{ key: string; before?: VaultFile; after?: VaultFile }>): Promise<void>;
}

export const trashRecordTitles = {
  tasks: 'مهمة', calendarEvents: 'حدث', paraItems: 'عنصر PARA', habits: 'عادة', focusSessions: 'جلسة تركيز',
  readingNotes: 'ملاحظة قراءة', books: 'كتاب', inboxCaptures: 'ملاحظة سريعة', notes: 'ملاحظة', flashcards: 'بطاقة مراجعة',
  wallets: 'محفظة', transactions: 'معاملة مالية', budgets: 'ميزانية', savingsGoals: 'هدف ادخار', debts: 'دين أو قسط',
  people: 'جهة تواصل', journalEntries: 'تدوينة', notifications: 'إشعار',
} as const;
export type TrashCollection = keyof typeof trashRecordTitles;
const isTrashCollection = (kind: string): kind is TrashCollection => Object.hasOwn(trashRecordTitles, kind);
export const isActiveRecord = (record: object) => !(record as { deletedAt?: string }).deletedAt;

export function trashedRecord(file: VaultFile) {
  const { kind, record } = decodeRecord(file);
  if (isTrashCollection(kind) && !isActiveRecord(record)) {
    return { kind, id: record.id, title: String(record.title ?? record.name ?? record.category ?? record.front ?? record.quote ?? record.text ?? record.date ?? record.id).slice(0, 160) };
  }
}

export class MarkdownVault {
  private readonly cache = new Map<Collection, unknown[]>();
  private readonly subscribers = new Set<() => void>();
  private snapshot: VaultSnapshot = { files: [], baselines: {}, conflicts: [], trash: [] };
  private exchangeQueue = Promise.resolve();
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly storageKey: string;
  private database?: IDBDatabase;
  private saveError?: string;

  constructor(scope: string, private readonly persistent: boolean) {
    this.storageKey = 'hz-life-os.v1.vault.' + scope;
  }

  async initialize() {
    if (!this.persistent || this.database) return;
    this.database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('hz-life-os-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('vaults');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    const snapshot = await new Promise<VaultSnapshot | undefined>((resolve, reject) => {
      const request = this.database!.transaction('vaults').objectStore('vaults').get(this.storageKey);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    if (snapshot) {
      indexFiles(snapshot.files);
      this.snapshot = snapshot;
    }
  }

  async flush() {
    if (!this.database) return;
    await new Promise<void>((resolve, reject) => {
      // Transactions touching the same store finish in order.
      const transaction = this.database!.transaction('vaults', 'readwrite');
      transaction.oncomplete = () => this.saveError ? reject(new Error(this.saveError)) : resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  }

  getSaveError = () => this.saveError;

  private persist(snapshot: VaultSnapshot) {
    if (!this.database) return;
    const transaction = this.database.transaction('vaults', 'readwrite', { durability: 'strict' });
    transaction.objectStore('vaults').put(snapshot, this.storageKey);
    transaction.onabort = () => {
      this.saveError = 'تعذر حفظ ملفات Markdown محليًا. صدّر نسخة احتياطية قبل إغلاق التطبيق.';
      this.subscribers.forEach(listener => listener());
    };
    transaction.oncomplete = () => {
      if (!this.saveError) return;
      this.saveError = undefined;
      this.subscribers.forEach(listener => listener());
    };
  }

  subscribe = (listener: () => void) => {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private commit(snapshot: VaultSnapshot) {
    this.persist(snapshot);
    const kinds = new Set([...this.snapshot.files, ...snapshot.files].map(file => decodeRecord(file).kind));
    const references = new Set(this.snapshot.files);
    if (snapshot.files !== this.snapshot.files) {
      for (const kind of kinds) {
        if (kind === 'attachments') continue;
        const before = this.snapshot.files.filter(file => decodeRecord(file).kind === kind);
        const after = snapshot.files.filter(file => decodeRecord(file).kind === kind);
        if (before.length !== after.length || after.some((file, index) => !references.has(file) || before[index] !== file)) {
          this.cache.delete(kind);
        }
      }
    }
    this.snapshot = snapshot;
    this.subscribers.forEach(listener => listener());
  }

  read<T>(kind: Collection, initial: T[]): T[] {
    if (!this.cache.has(kind)) {
      const records = this.snapshot.files
        .map(decodeRecord)
        .filter(entry => entry.kind === kind)
        .map(entry => entry.record);
      this.cache.set(kind, records.length ? records : (!this.persistent && !this.snapshot.files.length) ? initial : []);
    }
    return this.cache.get(kind) as T[];
  }

  active<T extends object>(kind: TrashCollection): T[] { return this.read<T>(kind, []).filter(isActiveRecord); }

  seed(initial: Partial<Record<Collection, unknown[]>>) {
    if (this.persistent || this.snapshot.files.length) return;
    const files = Object.entries(initial).flatMap(([kind, values]) =>
      values.map(value => encodeRecord(kind as Collection, value as RecordData))
    );
    this.commit({ ...this.snapshot, files });
  }

  update<T>(kind: Collection, action: SetStateAction<T[]>, initial: T[]) {
    this.batch(edit => edit.update(kind, action, initial));
  }

  batch(changes: (editor: Pick<MarkdownVault, 'update'>) => void) {
    let files = this.snapshot.files;
    changes({
      update: <T>(kind: Collection, action: SetStateAction<T[]>, initial: T[]) => {
        const previous = files === this.snapshot.files ? this.read(kind, initial) : files.flatMap(file => {
          const entry = decodeRecord(file);
          return entry.kind === kind ? [entry.record as T] : [];
        });
        const next = typeof action === 'function' ? action(previous) : action;
        if (next === previous) return;
        const current = indexFiles(files);
        const oldRecords = new Map(previous.map(record => [(record as RecordData).id, record]));
        const updated = next.map(record => {
          const data = record as RecordData;
          const file = current.get(`${kind}:${data.id}`);
          return file && oldRecords.get(data.id) === record ? file : encodeRecord(kind, data, file?.path);
        });
        files = [...files.filter(file => decodeRecord(file).kind !== kind), ...updated];
      },
    });
    if (files === this.snapshot.files) return;
    indexFiles(files);
    this.commit({ ...this.snapshot, files });
  }

  importFiles(files: VaultFile[], replace = false) {
    const incoming = indexFiles(files);
    const current = indexFiles(this.snapshot.files);
    if (replace) current.clear();
    for (const [key, file] of incoming) current.set(key, file);
    const next = [...current.values()];
    indexFiles(next);
    this.commit({ ...this.snapshot, files: next });
  }

  mergeImport(files: VaultFile[]) {
    const incoming = indexFiles(files);
    const current = indexFiles(this.snapshot.files);
    const conflicts = new Map(this.snapshot.conflicts.map(conflict => [conflict.key, conflict]));
    for (const [key, file] of incoming) {
      const existing = current.get(key);
      if (!existing) current.set(key, file);
      else if (!sameFile(existing, file)) conflicts.set(key, { key, local: existing, external: file });
    }
    const next = [...current.values()];
    indexFiles(next);
    this.commit({ ...this.snapshot, files: next, conflicts: [...conflicts.values()] });
  }

  editFile(path: string, text: string, baseline: string) {
    const previous = this.snapshot.files.find(file => file.path === path);
    if (!previous) throw new Error('الملف غير موجود');
    if (decodeRecord(previous).kind === 'attachments') throw new Error('يمكن تحرير الصور بمحرر الصور');
    const edited = { path, text };
    if (decodeRecord(previous).key !== decodeRecord(edited).key) throw new Error('معرّف السجل ونوعه ثابتان');
    if (previous.text !== baseline) this.mergeImport([edited]);
    else this.importFiles([edited]);
  }

  deleteFile(path: string) {
    const file = this.snapshot.files.find(item => item.path === path);
    if (!file) throw new Error('الملف غير موجود');
    this.commit({
      ...this.snapshot,
      files: this.snapshot.files.filter(item => item !== file),
      trash: [...this.snapshot.trash, file],
    });
  }

  trashRecord(kind: TrashCollection, id: string) {
    if (!this.read<RecordData>(kind, []).some(item => item.id === id && isActiveRecord(item))) return false;
    const deletedAt = new Date().toISOString();
    this.update<RecordData>(kind, rows => rows.map(item => item.id === id ? { ...item, deletedAt } : item), []);
    return true;
  }

  restoreRecord(kind: TrashCollection, id: string) {
    const rows = this.read<RecordData>(kind, []);
    const record = rows.find(item => item.id === id && !isActiveRecord(item));
    if (!record) return false;
    if (kind === 'journalEntries' && rows.some(item => isActiveRecord(item) && item.date === record.date)) {
      throw new Error('فيه تدوينة نشطة في نفس اليوم. انقلها للسلة قبل استعادة التدوينة دي.');
    }
    this.update<RecordData>(kind, previous => previous.map(item => item.id === id ? { ...item, deletedAt: undefined } : item), []);
    return true;
  }

  trashReadingNote(bookId: string, id: string) {
    const book = this.read<BookItem>('books', []).find(item => item.id === bookId);
    const legacy = book?.highlights.find(note => note.id === id);
    const stored = this.read<BookHighlight>('readingNotes', []).find(note => note.id === id);
    const saved = stored?.bookId === bookId ? stored : undefined;
    const note = saved ?? legacy;
    if (!note || (!legacy && !isActiveRecord(note))) return;
    const deleted = { ...note, bookId, id: stored && !saved ? `reading-${crypto.randomUUID()}` : id, deletedAt: new Date().toISOString() };
    this.batch(editor => {
      if (legacy) editor.update<BookItem>('books', rows => rows.map(item => item.id === bookId ? {
        ...item, highlights: item.highlights.filter(note => note.id !== id),
      } : item), []);
      editor.update<BookHighlight>('readingNotes', rows => [deleted, ...rows.filter(item => item.id !== deleted.id)], []);
    });
    return deleted.id;
  }

  restore(file: VaultFile) {
    if (!this.snapshot.trash.includes(file)) throw new Error('الملف غير موجود في السلة');
    const { key } = decodeRecord(file);
    const current = indexFiles(this.snapshot.files);
    if (current.has(key)) throw new Error('يوجد سجل نشط بالمعرّف نفسه');
    const files = [...current.values(), file];
    indexFiles(files);
    this.commit({ ...this.snapshot, files, trash: this.snapshot.trash.filter(item => item !== file) });
  }

  purgeTrash(selected: readonly VaultFile[]) {
    const selection = new Set(selected);
    const { files, trash } = this.snapshot;
    const keptFiles = files.filter(file => !selection.has(file) || !trashedRecord(file));
    const keptTrash = trash.filter(file => !selection.has(file));
    const removed = files.length - keptFiles.length + trash.length - keptTrash.length;
    if (removed) this.commit({ ...this.snapshot, files: keptFiles.length === files.length ? files : keptFiles, trash: keptTrash });
    return removed;
  }

  resolve(key: string, choice: 'local' | 'external') {
    const conflict = this.snapshot.conflicts.find(item => item.key === key);
    if (!conflict) return;
    const current = indexFiles(this.snapshot.files);
    if (choice === 'external') {
      if (conflict.external) current.set(key, conflict.external);
      else current.delete(key);
    }
    const removed = this.snapshot.conflicts.filter(item => item.key !== key);
    const trash = [...this.snapshot.trash];
    const other = choice === 'external' ? conflict.local : conflict.external;
    if (other) trash.push(other);
    this.commit({ ...this.snapshot, files: [...current.values()], conflicts: removed, trash });
  }

  private targetFiles(targetId: string) {
    return targetId === 'drive' ? this.snapshot.files.filter(file => decodeRecord(file).kind !== 'focusTimer') : this.snapshot.files;
  }

  pendingFor(targetId: string) {
    const current = indexFiles(this.targetFiles(targetId));
    const baseline = indexFiles(this.snapshot.baselines[targetId] ?? []);
    const keys = new Set([...current.keys(), ...baseline.keys()]);
    return [...keys].filter(key => !sameFile(current.get(key), baseline.get(key))).length;
  }

  sync(targetId: string, target: VaultTarget): Promise<void> {
    const existing = this.inFlight.get(targetId);
    if (existing) return existing;
    const pending = this.exchangeQueue.then(() => this.exchange(targetId, target)).finally(() => this.inFlight.delete(targetId));
    this.exchangeQueue = pending.catch(() => {});
    this.inFlight.set(targetId, pending);
    return pending;
  }

  private async exchange(targetId: string, target: VaultTarget) {
    const remote = indexFiles(await target.list());
    const base = indexFiles(this.snapshot.baselines[targetId] ?? []);
    const localBefore = indexFiles(this.targetFiles(targetId));
    const keys = new Set([...base.keys(), ...localBefore.keys(), ...remote.keys()]);
    const conflicts = new Map(this.snapshot.conflicts.map(conflict => [conflict.key, conflict]));
    const accepted = indexFiles(this.snapshot.files);
    const changes: Array<{ key: string; before?: VaultFile; after?: VaultFile }> = [];
    const startingTrash = this.snapshot.trash;
    const newlyTrashed: VaultFile[] = [];

    for (const key of keys) {
      const local = localBefore.get(key);
      const external = remote.get(key);
      const previous = base.get(key);
      if (sameFile(local, external)) continue;
      if (conflicts.has(key)) {
        const conflict = conflicts.get(key)!;
        if (!sameFile(previous, external)) {
          if (conflict.external && !sameFile(conflict.external, external)) newlyTrashed.push(conflict.external);
          conflicts.set(key, { key, local, external });
        }
      } else if (sameFile(previous, external)) {
        changes.push({ key, before: external, after: local });
      } else if (sameFile(previous, local)) {
        if (external) accepted.set(key, external);
        else {
          if (local && !trashedRecord(local)) newlyTrashed.push(local);
          accepted.delete(key);
        }
      } else {
        conflicts.set(key, { key, local, external });
      }
    }

    if (changes.length) {
      const order = (change: typeof changes[number]) => change.key.startsWith('attachments:') ? (change.after ? 0 : 2) : 1;
      await target.write(changes.sort((first, second) => order(first) - order(second)));
    }

    // Retain edits made in the UI while the target was writing.
    const now = indexFiles(this.targetFiles(targetId));
    for (const key of new Set([...now.keys(), ...localBefore.keys()])) {
      const edited = now.get(key);
      if (sameFile(edited, localBefore.get(key))) continue;
      if (edited) accepted.set(key, edited);
      else accepted.delete(key);
      if (!sameFile(remote.get(key), base.get(key)) && !sameFile(remote.get(key), edited)) {
        conflicts.set(key, { key, local: edited, external: remote.get(key) });
      }
    }
    if (targetId === 'drive') {
      for (const [key, file] of indexFiles(this.snapshot.files)) {
        if (decodeRecord(file).kind === 'focusTimer') accepted.set(key, file);
      }
    }
    for (const change of changes) {
      if (change.after) remote.set(change.key, change.after);
      else remote.delete(change.key);
    }
    const files = [...accepted.values()];
    indexFiles(files);
    const trash = [...this.snapshot.trash];
    // Keep restorations and permanent deletions that happened while the target was writing.
    for (const file of newlyTrashed) {
      if (!startingTrash.some(existing => sameFile(existing, file)) && !trash.some(existing => sameFile(existing, file))) trash.push(file);
    }
    this.commit({
      files: files.length === this.snapshot.files.length && files.every((file, index) => file === this.snapshot.files[index]) ? this.snapshot.files : files,
      baselines: { ...this.snapshot.baselines, [targetId]: [...remote.values()] },
      conflicts: [...conflicts.values()],
      trash,
    });
  }
}

const empty: never[] = [];

export function useRecords<T>(vault: MarkdownVault, kind: Collection, initial: T[] = empty) {
  const read = useCallback(() => vault.read(kind, initial), [vault, kind, initial]);
  const records = useSyncExternalStore(vault.subscribe, read);
  const setRecords = useCallback((action: SetStateAction<T[]>) => vault.update(kind, action, initial), [vault, kind, initial]);
  return [records, setRecords] as const;
}

export function useActiveRecords<T extends object>(vault: MarkdownVault, kind: TrashCollection) {
  const [records, update] = useRecords<T>(vault, kind);
  return [useMemo(() => records.filter(isActiveRecord), [records]), update] as const;
}

// Local preferences and the running timer use the same serialization with a stable record ID.
export function useVaultValue<T extends object>(vault: MarkdownVault, kind: 'preferences' | 'focusTimer', initial: T) {
  const [records, setRecords] = useRecords<{ id: string; value: T }>(vault, kind);
  const setValue = useCallback((action: SetStateAction<T>) => {
    setRecords(previous => [...previous.filter(record => record.id !== 'current'), { id: 'current', value: typeof action === 'function' ? (action as (value: T) => T)(previous.find(record => record.id === 'current')?.value ?? initial) : action }]);
  }, [initial, setRecords]);
  return [records.find(record => record.id === 'current')?.value ?? initial, setValue] as const;
}
