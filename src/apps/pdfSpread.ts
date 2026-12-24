export function isLandscapeSpread(pageWidth: number, pageHeight: number): boolean {
  return pageWidth > 0 && pageHeight > 0 && pageWidth / pageHeight > 1.15;
}

/**
 * Returns true when a 2-page horizontal spread PDF should use half-page spread mode
 * (displaying one half-page cleanly at a time, panning left/right across the spread).
 */
export function shouldUseSpreadFit(
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  if (!isLandscapeSpread(pageWidth, pageHeight)) return false;
  if (viewportWidth <= 0 || viewportHeight <= 0) return true;
  return viewportWidth / viewportHeight < 1.15;
}

/**
 * Computes pan bounds when a page frame (`frameWidth x frameHeight`) is rendered inside a
 * stage viewport (`stageWidth x stageHeight`). When `stageHeight > frameHeight`, zooming in
 * expands into the extra vertical space before requiring vertical pan.
 */
export function spreadBounds(
  stageWidth: number,
  stageHeight: number,
  scale: number,
  spreadFitActive: boolean,
  frameWidth = stageWidth,
  frameHeight = stageHeight,
): { boundX: number; boundY: number } {
  const contentWidth = (spreadFitActive ? frameWidth * 2 : frameWidth) * scale;
  const contentHeight = frameHeight * scale;
  const boundX = Math.max(0, (contentWidth - stageWidth) / 2);
  const boundY = Math.max(0, (contentHeight - stageHeight) / 2);
  return { boundX, boundY };
}

/**
 * Computes starting horizontal offset for a 2-page spread when entering a page:
 * - `'right'`: aligns the RIGHT half of the spread (first page in RTL Arabic books) -> `x = -boundX`.
 * - `'left'`: aligns the LEFT half of the spread (second page when going backward) -> `x = +boundX`.
 */
export function spreadEntryX(
  stageWidth: number,
  scale: number,
  spreadFitActive: boolean,
  entryEdge: 'right' | 'left' = 'right',
  frameWidth = stageWidth,
): number {
  if (!spreadFitActive) return 0;
  const { boundX } = spreadBounds(stageWidth, 0, scale, true, frameWidth, 0);
  return entryEdge === 'right' ? -boundX : boundX;
}

/**
 * Determines whether a horizontal drag while zoomed/panned has reached a horizontal edge
 * and should start/advance a page-curl turn.
 * Returns `+1` (turn next), `-1` (turn prev), or `0` (still panning inside current page).
 */
export function edgeOverscrollDirection(
  currentX: number,
  boundX: number,
  stepDx: number,
  epsilon = 3,
): -1 | 0 | 1 {
  if (boundX <= 0 || stepDx === 0) return 0;
  if (stepDx > 0 && currentX >= boundX - epsilon) return 1;
  if (stepDx < 0 && currentX <= -boundX + epsilon) return -1;
  return 0;
}

/**
 * Computes the horizontal crop source X (in canvas pixels) for the currently visible half
 * of a 2-up spread canvas (`canvasWidth`) given current horizontal offset `viewX` and `boundX`.
 */
export function spreadVisibleSliceX(canvasWidth: number, viewX: number, boundX: number): number {
  const half = canvasWidth / 2;
  if (boundX <= 0) return half / 2;
  // viewX = +boundX => LEFT half (sx = 0); viewX = -boundX => RIGHT half (sx = half)
  const ratio = Math.max(0, Math.min(1, (boundX - viewX) / (2 * boundX)));
  return Math.round(ratio * half);
}
