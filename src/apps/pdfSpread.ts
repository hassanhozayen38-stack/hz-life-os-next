export function isLandscapeSpread(pageWidth: number, pageHeight: number): boolean {
  return pageWidth > 0 && pageHeight > 0 && pageWidth / pageHeight > 1.15;
}

/**
 * Returns true when a 2-page horizontal spread PDF should use half-page full-height spread mode
 * (filling the viewport height with one half-page at a time, panning left/right across the spread).
 */
export function shouldUseSpreadFit(
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  if (!isLandscapeSpread(pageWidth, pageHeight)) return false;
  if (viewportWidth <= 0 || viewportHeight <= 0) return true;
  // On portrait or narrow screens (aspect < 1.1), a 2-page spread becomes tiny if shown whole.
  return viewportWidth / viewportHeight < 1.15;
}

export function spreadBounds(
  stageWidth: number,
  stageHeight: number,
  scale: number,
  spreadFitActive: boolean,
): { boundX: number; boundY: number } {
  const boundX = spreadFitActive
    ? Math.max(0, stageWidth * (scale - 0.5))
    : Math.max(0, ((scale - 1) * stageWidth) / 2);
  const boundY = Math.max(0, ((scale - 1) * stageHeight) / 2);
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
): number {
  if (!spreadFitActive) return 0;
  const { boundX } = spreadBounds(stageWidth, 0, scale, true);
  return entryEdge === 'right' ? -boundX : boundX;
}

/**
 * Determines whether a horizontal drag while zoomed/panned has reached a horizontal edge
 * and should accumulate overscroll to turn the PDF page.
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
