import type { VaultFile } from './markdown';

export interface DriveFileMeta {
  id: string;
  path: string;
  version?: string;
  md5Checksum?: string;
  image: boolean;
}

export interface CachedDriveEntry {
  id: string;
  path: string;
  version?: string;
  md5Checksum?: string;
  etag?: string;
  text: string;
}

export interface DriveFetchedFile {
  id: string;
  etag?: string;
  file: VaultFile;
}

const memoryCache = new Map<string, Record<string, CachedDriveEntry>>();
let cacheDbPromise: Promise<IDBDatabase | undefined> | undefined;

function openCacheDb(): Promise<IDBDatabase | undefined> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(undefined);
  if (cacheDbPromise) return cacheDbPromise;
  cacheDbPromise = new Promise<IDBDatabase | undefined>(resolve => {
    try {
      const request = indexedDB.open('hz-life-os-drive-cache', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('accounts')) {
          request.result.createObjectStore('accounts');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
  return cacheDbPromise;
}

export async function readDriveCache(account: string): Promise<Record<string, CachedDriveEntry>> {
  const existing = memoryCache.get(account);
  if (existing) return existing;
  const db = await openCacheDb();
  if (!db) return {};
  return new Promise(resolve => {
    try {
      const request = db.transaction('accounts').objectStore('accounts').get(account);
      request.onsuccess = () => {
        const value = request.result && typeof request.result === 'object'
          ? (request.result as Record<string, CachedDriveEntry>)
          : {};
        memoryCache.set(account, value);
        resolve(value);
      };
      request.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function writeDriveCache(account: string, entries: Record<string, CachedDriveEntry>): Promise<void> {
  memoryCache.set(account, entries);
  const db = await openCacheDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const transaction = db.transaction('accounts', 'readwrite');
      transaction.objectStore('accounts').put(entries, account);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => resolve();
      transaction.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function clearDriveCache(account: string): void {
  memoryCache.delete(account);
  void openCacheDb().then(db => {
    if (!db) return;
    try {
      db.transaction('accounts', 'readwrite').objectStore('accounts').delete(account);
    } catch { /* ignore cache cleanup errors */ }
  });
}

export function isFreshDriveCache(cached: CachedDriveEntry | undefined, item: DriveFileMeta): cached is CachedDriveEntry {
  if (!cached || cached.path !== item.path) return false;
  if (item.version && cached.version === item.version) {
    return !item.md5Checksum || cached.md5Checksum === item.md5Checksum;
  }
  return Boolean(item.md5Checksum && cached.md5Checksum === item.md5Checksum && !item.version);
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  if (!items.length) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function syncDriveEntries(
  items: readonly DriveFileMeta[],
  cached: Record<string, CachedDriveEntry>,
  fetchOne: (item: DriveFileMeta) => Promise<{ text: string; etag?: string }>,
  concurrency = 8,
): Promise<{ files: DriveFetchedFile[]; entries: Record<string, CachedDriveEntry> }> {
  const misses: DriveFileMeta[] = [];
  const hits = new Map<string, CachedDriveEntry>();
  for (const item of items) {
    const entry = cached[item.id];
    if (isFreshDriveCache(entry, item)) hits.set(item.id, entry);
    else misses.push(item);
  }
  const downloaded = await mapWithConcurrency(misses, concurrency, async item => {
    const result = await fetchOne(item);
    return {
      id: item.id,
      path: item.path,
      version: item.version,
      md5Checksum: item.md5Checksum,
      etag: result.etag,
      text: result.text,
    } satisfies CachedDriveEntry;
  });
  const downloadedById = new Map(downloaded.map(entry => [entry.id, entry]));
  const entries: Record<string, CachedDriveEntry> = {};
  const files: DriveFetchedFile[] = [];
  for (const item of items) {
    const entry = hits.get(item.id) ?? downloadedById.get(item.id)!;
    entries[item.id] = entry;
    files.push({ id: entry.id, etag: entry.etag, file: { path: entry.path, text: entry.text } });
  }
  return { files, entries };
}
