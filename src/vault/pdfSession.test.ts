import assert from 'node:assert/strict';
import test from 'node:test';
import { completePageTurn, pageTurnProgress, PDF_CHUNK, PDF_WARM_LIMIT, PdfSessionBytes } from './pdfSession';

test('opened cloud PDF can read prepared chunks offline and releases them when closed', async () => {
  const bytes = new Uint8Array(PDF_CHUNK + 2).fill(11);
  bytes[PDF_CHUNK] = 42;
  let online = true;
  let reads = 0;
  const session = new PdfSessionBytes(bytes.length, async (begin, end) => {
    ++reads;
    if (!online) throw new Error('offline');
    return bytes.slice(begin, end);
  });
  assert.equal(await session.warm(), true);
  online = false;
  assert.deepEqual(await session.read(PDF_CHUNK - 1, PDF_CHUNK + 2), Uint8Array.of(11, 42, 11));
  assert.equal(reads, 2);
  session.close();
  assert.equal(session.signal.aborted, true);
  await assert.rejects(session.read(0, 1), /Abort/);
});

test('large PDFs stay on demand and failed ranges can be retried', async () => {
  let reads = 0;
  const session = new PdfSessionBytes(PDF_WARM_LIMIT + 1, async (begin, end) => {
    if (++reads === 1) throw new Error('offline');
    return new Uint8Array(end - begin);
  });
  assert.equal(await session.warm(), false);
  assert.equal(reads, 0);
  await assert.rejects(session.read(0, 1), /offline/);
  assert.deepEqual(await session.read(0, 1), Uint8Array.of(0));
  session.close();
});

test('a slow partial swipe maps to a held fold and decides only on release', () => {
  assert.equal(pageTurnProgress(135, 300), 0.5);
  assert.equal(pageTurnProgress(0, 300), 0);
  assert.equal(completePageTurn(60, 300, 350), false);
  assert.equal(completePageTurn(135, 300, 1000), true);
  assert.equal(completePageTurn(55, 300, 150), true);
});
