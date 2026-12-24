import test from 'node:test';
import assert from 'node:assert/strict';
import { edgeOverscrollDirection, isLandscapeSpread, shouldUseSpreadFit, spreadBounds, spreadEntryX } from './pdfSpread';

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

test('spreadBounds and spreadEntryX align exact right/left half of a 2-up spread', () => {
  const { boundX, boundY } = spreadBounds(400, 500, 1, true);
  assert.equal(boundX, 200);
  assert.equal(boundY, 0);
  // Arabic RTL: entering forward starts on RIGHT half (-boundX), entering backward starts on LEFT half (+boundX)
  assert.equal(spreadEntryX(400, 1, true, 'right'), -200);
  assert.equal(spreadEntryX(400, 1, true, 'left'), 200);
  // Additional pinch zoom expands both X and Y bounds smoothly
  const zoomed = spreadBounds(400, 500, 1.5, true);
  assert.equal(zoomed.boundX, 400);
  assert.equal(zoomed.boundY, 125);
});

test('edgeOverscrollDirection detects page-turn intent only once horizontal pan hits the edge', () => {
  const boundX = 200;
  // Mid-spread panning: no page turn yet
  assert.equal(edgeOverscrollDirection(0, boundX, 20), 0);
  assert.equal(edgeOverscrollDirection(0, boundX, -20), 0);
  // At left-half edge (+boundX), dragging right (+dx) triggers next page (+1)
  assert.equal(edgeOverscrollDirection(200, boundX, 15), 1);
  // At left-half edge (+boundX), dragging left (-dx) pans back toward right half (0)
  assert.equal(edgeOverscrollDirection(200, boundX, -15), 0);
  // At right-half edge (-boundX), dragging left (-dx) triggers previous page (-1)
  assert.equal(edgeOverscrollDirection(-200, boundX, -15), -1);
});
