import { parseDocument, stringify } from 'yaml';

export const collections = {
  tasks: ['Tasks', 'description', ['title', 'status', 'priority', 'tags', 'subtasks', 'attachments']],
  calendarEvents: ['Calendar', '', ['title', 'date', 'source']],
  paraItems: ['PARA', 'subtitle', ['title', 'kind', 'coverMode', 'color', 'iconName']],
  habits: ['Habits', '', ['title', 'type', 'logs', 'schedule']],
  focusSessions: ['Focus', '', ['mode', 'durationMinutes', 'date']],
  readingNotes: ['Reading Notes', 'note', ['bookId', 'page', 'chapter', 'quote', 'createdAt']],
  books: ['Library', 'personalNotes', ['title', 'status', 'totalPages', 'chapters', 'bookmarks', 'highlights', 'categories']],
  inboxCaptures: ['Inbox', 'text', ['createdAt']],
  notes: ['Knowledge', 'content', ['title', 'category', 'tags', 'attachments', 'revisions']],
  flashcards: ['Review', 'back', ['deck', 'front', 'dueDate']],
  wallets: ['Wallets', '', ['name', 'currency', 'balance']],
  transactions: ['Transactions', 'note', ['type', 'amount', 'currency', 'walletId', 'date']],
  budgets: ['Budgets', '', ['category', 'limit']],
  savingsGoals: ['Savings', '', ['title', 'target']],
  debts: ['Debts', '', ['title', 'totalAmount', 'paidAmount']],
  people: ['Relationships', '', ['name', 'logs', 'nextFollowUpDate']],
  journalEntries: ['Journal', 'content', ['title', 'date', 'photos', 'gratitude']],
  notifications: ['Notifications', 'body', ['title', 'status', 'sourceApp']],
  preferences: ['Settings', '', ['value']],
  focusTimer: ['FocusTimer', '', ['value']],
} as const;

export type Collection = keyof typeof collections;
export interface VaultFile {
  path: string;
  text: string;
}

export type RecordData = Record<string, unknown> & { id: string };

const validId = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/u;
const reserved = new Set(['__proto__', 'constructor', 'prototype']);
const isSafeId = (id: unknown): id is string =>
  typeof id === 'string' && validId.test(id) && !reserved.has(id);

function checkPath(path: string) {
  if (typeof path !== 'string' || !path.endsWith('.md') || path.length > 240 ||
      /[\\\u0000-\u001f]/u.test(path) ||
      path.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.'))) {
    throw new Error('مسار Markdown غير صالح');
  }
}

export function encodeRecord(kind: Collection, input: RecordData, path?: string): VaultFile {
  const [folder, bodyField] = collections[kind];
  const { id, ...fields } = input;
  if (!isSafeId(id)) throw new Error('معرّف السجل غير صالح');
  const body = (bodyField && typeof fields[bodyField] === 'string') ? fields[bodyField] as string : '';
  if (bodyField) delete fields[bodyField];
  delete fields.hz_id;
  delete fields.hz_type;
  delete fields.hz_schema;
  const file = {
    path: path ?? `${folder}/${id}.md`,
    text: `---\n${stringify({ hz_schema: 1, hz_id: id, hz_type: kind, ...fields }, { lineWidth: 0 })}---\n\n${body}`,
  };
  checkPath(file.path);
  return file;
}

const listFields = new Set(['tags', 'subtasks', 'attachments', 'chapters', 'bookmarks', 'highlights', 'categories', 'revisions', 'photos', 'gratitude']);
const numericFields = new Set(['page', 'totalPages', 'balance', 'amount', 'durationMinutes', 'limit', 'target', 'totalAmount', 'paidAmount']);

type IndexedRecord = { kind: Collection | 'attachments'; record: RecordData; key: string };
const decodedFiles = new WeakMap<VaultFile, IndexedRecord>();

export function decodeRecord(file: VaultFile): IndexedRecord {
  const cached = decodedFiles.get(file);
  if (cached) return cached;
  const attachment = attachmentPattern.exec(file.path);
  if (attachment) {
    if (typeof file.text !== 'string' || file.text.length > 2_800_000 || !file.text.startsWith('/9j/') ||
        file.text.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/u.test(file.text)) throw new Error('ملف قصاصة JPEG غير صالح');
    const id = attachment[1];
    const decoded: IndexedRecord = { kind: 'attachments', record: { id }, key: 'attachments:' + id };
    decodedFiles.set(file, decoded);
    return decoded;
  }
  checkPath(file.path);
  const source = file.text.replace(/^\uFEFF/u, '').replace(/\r\n/g, '\n');
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(source);
  if (!header) throw new Error(`YAML front matter غير موجود في ${file.path}`);
  const yaml = parseDocument(header[1], { strict: true, uniqueKeys: true });
  if (yaml.errors.length) throw new Error(`YAML غير صالح في ${file.path}`);
  const parsed = yaml.toJS({ maxAliasCount: 0 });
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('بيانات السجل غير صالحة');
  const { hz_id, hz_type, hz_schema, id: _ignored, ...fields } = parsed;
  if (!isSafeId(hz_id) || typeof hz_type !== 'string' || !Object.hasOwn(collections, hz_type) || hz_schema !== 1) {
    throw new Error(`معرّف السجل أو نوعه أو إصداره غير صالح في ${file.path}`);
  }
  const kind = hz_type as Collection;
  const [, bodyField, required] = collections[kind];
  if (bodyField) fields[bodyField] = source.slice(header[0].length).replace(/^\n/u, '');
  const invalid = required.some(field => {
    const value = fields[field];
    if (listFields.has(field) || (field === 'logs' && kind === 'people')) return !Array.isArray(value);
    if (numericFields.has(field)) return typeof value !== 'number' || !Number.isFinite(value);
    if (field === 'logs' || field === 'value') return !value || typeof value !== 'object' || Array.isArray(value);
    return typeof value !== 'string';
  });
  if (invalid) throw new Error(`هناك حقول إلزامية ناقصة أو غير صالحة في ${file.path}`);
  const decoded = { kind, record: { ...fields, id: hz_id }, key: `${kind}:${hz_id}` };
  decodedFiles.set(file, decoded);
  return decoded;
}

export function indexFiles(files: VaultFile[]): Map<string, VaultFile> {
  const index = new Map<string, VaultFile>();
  const paths = new Set<string>();
  for (const file of files) {
    const { key } = decodeRecord(file);
    if (index.has(key) || paths.has(file.path)) throw new Error(`سجل أو مسار مكرر في ${file.path}`);
    index.set(key, file);
    paths.add(file.path);
  }
  return index;
}

export function sameFile(a?: VaultFile, b?: VaultFile) {
  return a?.path === b?.path && a?.text === b?.text;
}

const attachmentPattern = /^Attachments\/(crop-[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\.jpg$/u;
export const isAttachmentPath = (path: string) => attachmentPattern.test(path);
export const jpegPrefix = 'data:image/jpeg;base64,';

export function createCropAttachment(uri: string): VaultFile {
  if (!uri.startsWith(jpegPrefix)) throw new Error('تعذّر تجهيز ملف القصاصة');
  const file = { path: `Attachments/crop-${crypto.randomUUID()}.jpg`, text: uri.slice(jpegPrefix.length) };
  decodeRecord(file);
  return file;
}

export function encodeBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  return btoa(parts.join(''));
}

export function decodeBase64(text: string) {
  return Uint8Array.from(atob(text), letter => letter.charCodeAt(0));
}
