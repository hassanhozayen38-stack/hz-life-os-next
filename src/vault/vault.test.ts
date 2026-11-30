import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeRecord, encodeRecord, indexFiles, sameFile, type VaultFile } from './markdown';
import { MarkdownVault, type VaultTarget } from './vault';
import { bankRows } from './csv';

const makeNote = (text: string, path?: string) => encodeRecord('notes', {
  id: 'n1', title: 'ملاحظة', category: 'عام', tags: [], attachments: [],
  pinned: false, favorite: false, updatedAt: '2026-11-30', revisions: [], content: text,
}, path);

class MemoryTarget implements VaultTarget {
  files: VaultFile[] = [];
  writes = 0;
  list = async () => this.files;
  async write(changes: Parameters<VaultTarget['write']>[0]) {
    const current = indexFiles(this.files);
    for (const change of changes) {
      assert.ok(sameFile(current.get(change.key), change.before));
      if (change.after) current.set(change.key, change.after);
      else current.delete(change.key);
    }
    this.files = [...current.values()];
    this.writes += changes.length;
  }
}

test('Markdown body, identity and filename survive roundtrip and rename', () => {
  const file = makeNote('# نص\n\n[[Project 1]]\n---', 'Knowledge/ملاحظة.md');
  const decoded = decodeRecord(file);
  assert.equal(decoded.key, 'notes:n1');
  assert.equal(decoded.record.content, '# نص\n\n[[Project 1]]\n---');
  assert.throws(() => indexFiles([file, { ...file, path: 'Research/new.md' }]), /مكرر/);
  assert.throws(() => decodeRecord({ ...file, path: '../escape.md' }), /مسار/);
});

test('devices exchange edits, keep both conflicting copies, retry without duplication', async () => {
  const target = new MemoryTarget();
  const first = new MarkdownVault('a', false);
  const second = new MarkdownVault('a', false);
  const original = makeNote('original');
  first.importFiles([original]);
  await first.sync('drive', target);
  await first.sync('drive', target);
  assert.equal(target.writes, 1);
  await second.sync('drive', target);
  first.importFiles([makeNote('one')]);
  const renamed = makeNote('two', 'renamed.md');
  second.importFiles([renamed]);
  await first.sync('drive', target);
  await second.sync('drive', target);
  const conflict = second.getSnapshot().conflicts[0];
  assert.equal(conflict.local?.path, 'renamed.md');
  assert.match(conflict.external!.text, /one$/);
  second.resolve(conflict.key, 'local');
  await second.sync('drive', target);
  await first.sync('drive', target);
  assert.deepEqual(target.files, [renamed]);
  assert.deepEqual(first.getSnapshot().files, [renamed]);
  assert.match(second.getSnapshot().trash[0].text, /one$/);
  target.files = [];
  await first.sync('drive', target);
  assert.equal(first.getSnapshot().files.length, 0);
  first.restore(first.getSnapshot().trash[0]);
  await first.sync('drive', target);
  assert.deepEqual(target.files, [renamed]);
});

test('device timer survives Drive exchange without uploading local Webhook configuration', async () => {
  const target = new MemoryTarget();
  const vault = new MarkdownVault('a', false);
  const timer = encodeRecord('focusTimer', { id: 'current', value: { running: true, webhookUrl: 'https://any.example/' } });
  vault.importFiles([timer, makeNote('n')]);
  await vault.sync('drive', target);
  assert.equal(target.files.length, 1);
  assert.equal(vault.getSnapshot().files.length, 2);
  assert.equal(vault.pendingFor('drive'), 0);
});

test('statement preview parses escaped fields and deduplicates across imports', () => {
  const text = 'date,description,amount,reference\r\n2026-11-30,"Coffee, ""black""",-25.20,abc\r\n2026-11-30,test,-15,abc\r\n';
  const parsed = bankRows(text, 'wallet', new Set());
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].description, 'Coffee, "black"');
  assert.equal(parsed[0].amount, 25.2);
  assert.equal(parsed[0].type, 'expense');
  assert.equal(bankRows(text, 'wallet', new Set([parsed[0].id])).length, 0);
  assert.equal(bankRows(text, 'other-wallet', new Set([parsed[0].id])).length, 1);
});

test('stores a crop as separate JPEG and uploads it before its reading note', async () => {
  const { createCropAttachment, jpegPrefix } = await import('./markdown');
  const target = new MemoryTarget();
  const vault = new MarkdownVault('crop-source', false);
  // JPEG header bytes, sufficient to exercise binary transport and validation.
  const crop = createCropAttachment(jpegPrefix + '/9j/4A==');
  const note = encodeRecord('readingNotes', {
    id: 'reading-note-1', page: 2, bookId: 'book-1', quote: '', chapter: 'PDF',
    createdAt: '2026-11-30', attachment: crop.path, note: 'اختبار القصاصة',
  });
  vault.importFiles([note, crop]);
  await vault.sync('drive', target);
  assert.deepEqual(target.files, [crop, note]);
  assert.ok(!note.text.includes(jpegPrefix));
  const restored = new MarkdownVault('crop-restore', false);
  await restored.sync('drive', target);
  assert.equal(restored.read('readingNotes', []).length, 1);
  assert.deepEqual(restored.getSnapshot().files.find(file => file.path === crop.path), crop);
  assert.throws(() => decodeRecord({ ...crop, text: 'not a JPEG' }), /JPEG/);
});
