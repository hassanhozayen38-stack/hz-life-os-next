import test from 'node:test';
import assert from 'node:assert/strict';
import {
  edgeOverscrollDirection,
  isLandscapeSpread,
  shouldUseSpreadFit,
  spreadBounds,
  spreadEntryX,
  spreadVisibleSliceX,
} from './pdfSpread';

test('isLandscapeSpread detects 2-page horizontal spreads and ignores normal portrait pages', () => {
  assert.equal(isLandscapeSpread(1600, 1000), true);
  assert.equal(isLandscapeSpread(1200, 900), true);
  assert.equal(isLandscapeSpread(800, 1100), false);
  assert.equal(isLandscapeSpread(1000, 1000), false);
});

test('shouldUseSpreadFit enables half-page spread zoom on portrait phones and disables on wide landscape', () => {
  assert.equal(shouldUseSpreadFit(1600, 1000, 390, 844), true);
  assert.equal(shouldUseSpreadFit(1600, 1000, 1280, 800), false);
  assert.equal(shouldUseSpreadFit(800, 1100, 390, 844), false);
});

test('spreadBounds uses full stage height when zooming so bottom space is utilized', () => {
  // Stage is 400x760 (full remaining height), page frame at scale 1 is 400x560
  const at1x = spreadBounds(400, 760, 1, true, 400, 560);
  assert.equal(at1x.boundX, 200);
  assert.equal(at1x.boundY, 0);

  // At 1.25x zoom, frame height is 700 <= 760: expands into bottom space with zero clipping!
  const at125x = spreadBounds(400, 760, 1.25, true, 400, 560);
  assert.equal(at125x.boundX, 300);
  assert.equal(at125x.boundY, 0);

  // At 1.5x zoom, frame height is 840 > 760: boundY = (840 - 760) / 2 = 40
  const at150x = spreadBounds(400, 760, 1.5, true, 400, 560);
  assert.equal(at150x.boundX, 400);
  assert.equal(at150x.boundY, 40);

  assert.equal(spreadEntryX(400, 1, true, 'right', 400), -200);
  assert.equal(spreadEntryX(400, 1, true, 'left', 400), 200);
});

test('spreadVisibleSliceX maps pan offset to exact canvas half for 3D page-curl snapshot', () => {
  assert.equal(spreadVisibleSliceX(1600, 200, 200), 0); // LEFT half
  assert.equal(spreadVisibleSliceX(1600, -200, 200), 800); // RIGHT half
  assert.equal(spreadVisibleSliceX(1600, 0, 200), 400); // center
});

test('edgeOverscrollDirection detects page-turn intent only once horizontal pan hits the edge', () => {
  const boundX = 200;
  assert.equal(edgeOverscrollDirection(0, boundX, 20), 0);
  assert.equal(edgeOverscrollDirection(200, boundX, 15), 1);
  assert.equal(edgeOverscrollDirection(200, boundX, -15), 0);
  assert.equal(edgeOverscrollDirection(-200, boundX, -15), -1);
});
