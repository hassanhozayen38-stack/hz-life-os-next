import { decodeBase64, encodeBase64, isAttachmentPath, indexFiles, sameFile, type VaultFile } from './markdown';
import type { VaultTarget } from './vault';

export type Platform = 'Linux' | 'Windows' | 'macOS' | 'Android' | 'Web';
export interface Reminder {
  id: string;
  title: string;
  app: string;
  item?: string;
  at: number;
}
export interface WidgetSummary {
  id: string;
  label: string;
  detail: string;
  accent: string;
  endsAt?: number;
  focus?: {
    token?: string; mode: string; secondsLeft: number; endsAt?: number; round: number;
    focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number; roundsBeforeLongBreak: number;
    autoStartNext: boolean; notification: boolean;
  };
  item?: string;
  rows?: { id: string; title: string; detail?: string; done?: boolean; answer?: string; color?: string; week?: boolean[]; group?: string; page?: number; total?: number }[];
  week?: boolean[];
  prompt?: string;
  date?: string;
}
export interface NativeBridge {
  platform: Platform;
  deviceLabel?: string;
  request(operation: string, payload?: unknown): Promise<unknown>;
}

declare global {
  interface Window {
    hzNative?: NativeBridge;
    hzAndroid?: { dispatch(message: string): void };
    hzAndroidReply?: (result: { id: number; value?: unknown; error?: string }) => void;
    hzOpenItem?: (app: string, item?: string) => void;
    hzHandleBack?: () => boolean;
    hzBackHandlers?: (() => boolean)[];
    showDirectoryPicker?: (options: { mode: 'readwrite'; id: string }) => Promise<FileSystemDirectoryHandle>;
  }
}

export function registerBackHandler(handler: () => boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  const stack = (window.hzBackHandlers ??= []);
  stack.push(handler);
  return () => {
    const idx = stack.lastIndexOf(handler);
    if (idx !== -1) stack.splice(idx, 1);
  };
}

if (window.hzAndroid) {
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  let sequence = 0;
  window.hzAndroidReply = ({ id, value, error }) => {
    const call = pending.get(id);
    if (!call) return;
    pending.delete(id);
    if (error) call.reject(new Error(error));
    else call.resolve(value);
  };
  window.hzNative = {
    platform: 'Android',
    request(operation, payload) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, { resolve, reject });
        window.hzAndroid!.dispatch(JSON.stringify({ id, operation, payload }));
      });
    },
  };
}

export const platform = window.hzNative?.platform ?? 'Web';

export function nativeRequest<T>(operation: string, payload?: unknown): Promise<T> {
  if (!window.hzNative) return Promise.reject(new Error('هذا الإجراء يتطلب تطبيق النظام'));
  return window.hzNative.request(operation, payload) as Promise<T>;
}

export function nativeVault(scope: string): VaultTarget {
  return {
    list: () => nativeRequest<VaultFile[]>('vault.list', { scope }),
    write: changes => nativeRequest<void>('vault.write', { scope, changes }),
  };
}

async function* walk(dir: FileSystemDirectoryHandle, prefix = ''): AsyncGenerator<VaultFile> {
  const entries = dir as FileSystemDirectoryHandle & {
    values(): AsyncIterableIterator<FileSystemFileHandle | FileSystemDirectoryHandle>;
  };
  for await (const handle of entries.values()) {
    if (handle.name.startsWith('.')) continue;
    const path = prefix + handle.name;
    if (handle.kind === 'directory') {
      yield* walk(handle, path + '/');
    } else if (isAttachmentPath(path)) {
      yield { path, text: encodeBase64(await (await handle.getFile()).arrayBuffer()) };
    } else if (handle.name.endsWith('.md')) {
      yield { path, text: await (await handle.getFile()).text() };
    }
  }
}

async function directoryAt(root: FileSystemDirectoryHandle, path: string, create = false) {
  const parts = path.split('/');
  const name = parts.pop()!;
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
  return { dir, name };
}

export function directoryVault(root: FileSystemDirectoryHandle): VaultTarget {
  return {
    async list() {
      const files: VaultFile[] = [];
      for await (const file of walk(root)) files.push(file);
      return files;
    },
    async write(changes) {
      const current = indexFiles(await this.list());
      for (const { key, before } of changes) {
        if (!sameFile(current.get(key), before)) throw new Error('تغيّر المجلد أثناء الحفظ. أعد القراءة.');
      }
      for (const { before, after } of changes) {
        if (after) {
          const { dir, name } = await directoryAt(root, after.path, true);
          const file = await dir.getFileHandle(name, { create: true });
          const writable = await file.createWritable();
          await writable.write(isAttachmentPath(after.path) ? decodeBase64(after.text) : after.text);
          await writable.close();
        }
        if (before && before.path !== after?.path) {
          const { dir, name } = await directoryAt(root, before.path);
          await dir.removeEntry(name);
        }
      }
    },
  };
}

export async function storeDirectory(key: string, directory?: FileSystemDirectoryHandle) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('hz-life-os-directory', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('handles');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<FileSystemDirectoryHandle | undefined>((resolve, reject) => {
      const tx = database.transaction('handles', directory ? 'readwrite' : 'readonly');
      const store = tx.objectStore('handles');
      const request = directory ? store.put(directory, key) : store.get(key);
      tx.oncomplete = () => resolve(directory ?? request.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}
