import assert from 'node:assert/strict';
import test from 'node:test';
import { isFreshDriveCache, mapWithConcurrency, syncDriveEntries, type CachedDriveEntry, type DriveFileMeta } from './driveCache';

test('drive cache reuses unchanged files, refetches changed versions/paths, and prunes deleted files', async () => {
  const items: DriveFileMeta[] = [
    { id: 'f1', path: 'Tasks/a.md', version: '3', md5Checksum: 'aaa', image: false },
    { id: 'f2', path: 'Debts/b.md', version: '5', md5Checksum: 'bbb', image: false },
    { id: 'f3', path: 'Notes/c-renamed.md', version: '2', md5Checksum: 'ccc', image: false },
    { id: 'f4', path: 'Journal/d.md', version: '1', md5Checksum: 'ddd', image: false },
  ];
  const cached: Record<string, CachedDriveEntry> = {
    f1: { id: 'f1', path: 'Tasks/a.md', version: '3', md5Checksum: 'aaa', etag: '"e1"', text: 'cached-a' },
    f2: { id: 'f2', path: 'Debts/b.md', version: '4', md5Checksum: 'old', etag: '"e2-old"', text: 'stale-b' },
    f3: { id: 'f3', path: 'Notes/c.md', version: '2', md5Checksum: 'ccc', etag: '"e3-old"', text: 'old-path-c' },
    deleted: { id: 'deleted', path: 'Tasks/removed.md', version: '1', md5Checksum: 'zzz', text: 'gone' },
  };
  assert.equal(isFreshDriveCache(cached.f1, items[0]), true);
  assert.equal(isFreshDriveCache(cached.f2, items[1]), false);
  assert.equal(isFreshDriveCache(cached.f3, items[2]), false);

  const fetched: string[] = [];
  const result = await syncDriveEntries(items, cached, async item => {
    fetched.push(item.id);
    return { text: `fresh-${item.id}`, etag: `"e-${item.id}"` };
  }, 4);

  assert.deepEqual(fetched.sort(), ['f2', 'f3', 'f4']);
  assert.equal(result.files.length, 4);
  assert.equal(result.files[0].file.text, 'cached-a');
  assert.equal(result.files[0].etag, '"e1"');
  assert.equal(result.files[1].file.text, 'fresh-f2');
  assert.equal(result.files[2].file.path, 'Notes/c-renamed.md');
  assert.equal(result.files[3].file.text, 'fresh-f4');
  assert.equal('deleted' in result.entries, false);
});

test('mapWithConcurrency downloads files in parallel without exceeding the concurrency limit', async () => {
  let active = 0;
  let peak = 0;
  const output = await mapWithConcurrency([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3, async value => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 10));
    active -= 1;
    return value * 2;
  });
  assert.deepEqual(output, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
  assert.ok(peak > 1 && peak <= 3, `expected peak concurrency in 2..3, got ${peak}`);
});
