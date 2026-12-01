import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { decodeRecord, encodeRecord } from './markdown';
import { parseWorkspaceBackup, replaceWorkspacePhotos, workspacePhotoReferences } from './workspaceBackup';

test('workspace transfer keeps journal identities and remaps shared Drive photos', () => {
  const previous = 'old-drive-photo';
  const next = 'new-drive-photo';
  const entries = ['entry-a', 'entry-b'].map(id => encodeRecord('journalEntries', {
    id, date: '2026-12-01', title: id, content: id, gratitude: [], photos: [{ driveFileId: previous, label: 'photo' }],
  }));
  const photo = { id: previous, label: 'photo', dataUrl: 'data:image/jpeg;base64,/9j/' };
  const backup = { format: 'hz-workspace-backup-v2', files: entries, photos: [photo] };
  assert.deepEqual([...workspacePhotoReferences(entries)], [[previous, 'photo']]);
  assert.deepEqual(parseWorkspaceBackup(JSON.stringify(backup)).photos, [photo]);
  assert.throws(() => parseWorkspaceBackup(JSON.stringify({ ...backup, photos: [] })));
  const moved = replaceWorkspacePhotos(entries, new Map([[previous, next]]));
  for (const [index, file] of moved.entries()) {
    const original = decodeRecord(entries[index]);
    const updated = decodeRecord(file);
    assert.equal(file.path, entries[index].path);
    assert.equal(updated.key, original.key);
    assert.deepEqual(updated.record, { ...original.record, photos: [{ driveFileId: next, label: 'photo' }] });
  }
  assert.deepEqual(parseWorkspaceBackup(JSON.stringify({
    format: 'hz-markdown-backup-v1', files: entries,
  })), { files: entries, photos: [] });
});
