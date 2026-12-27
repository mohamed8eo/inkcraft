import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH } from '../data/catalog';
import type { HandwritingFace, Manuscript } from '../types/studio';
import { renderPageToCanvas, type PaginatedPage } from './handwritingEngine';

export interface SpreadPair {
  spreadIndex: number;
  leftPageIndex: number | null;
  rightPageIndex: number | null;
  /** First logical page number (0-based) for stepping/labeling */
  firstIndex: number;
  /** Last logical page number (0-based) for stepping/labeling */
  lastIndex: number;
}

/**
 * Group consecutive pages into open-book spread pairs honoring reading direction:
 * - LTR: Page 1 on the left, Page 2 on the right (`[0, 1], [2, 3], ...`)
 * - RTL: Page 1 on the right, Page 2 on the left (`[1, 0], [3, 2], ...`)
 */
export function buildSpreadPairs(
  totalPages: number,
  direction: 'ltr' | 'rtl'
): SpreadPair[] {
  const safeTotal = Math.max(1, totalPages);
  const spreads: SpreadPair[] = [];

  for (let i = 0; i < safeTotal; i += 2) {
    const first = i;
    const second = i + 1 < safeTotal ? i + 1 : null;
    if (direction === 'rtl') {
      spreads.push({
        spreadIndex: spreads.length,
        leftPageIndex: second,
        rightPageIndex: first,
        firstIndex: first,
        lastIndex: second ?? first,
      });
    } else {
      spreads.push({
        spreadIndex: spreads.length,
        leftPageIndex: first,
        rightPageIndex: second,
        firstIndex: first,
        lastIndex: second ?? first,
      });
    }
  }

  return spreads;
}

export function findSpreadIndexForPage(
  spreads: SpreadPair[],
  pageIndex: number
): number {
  const idx = spreads.findIndex(
    (sp) => sp.leftPageIndex === pageIndex || sp.rightPageIndex === pageIndex
  );
  return idx >= 0 ? idx : 0;
}

export function formatSpreadLabel(spread: SpreadPair): string {
  if (spread.firstIndex === spread.lastIndex) {
    return `${spread.firstIndex + 1}`;
  }
  return `${spread.firstIndex + 1}–${spread.lastIndex + 1}`;
}

/**
 * Composite two consecutive rendered Page canvases side-by-side onto a single
 * open-book spread canvas with a subtle center spine/gutter shadow.
 */
export async function renderSpreadToCanvas(
  canvas: HTMLCanvasElement,
  spread: SpreadPair,
  pages: PaginatedPage[],
  manuscript: Manuscript,
  face: HandwritingFace,
  totalPages: number,
  scale = 1
): Promise<void> {
  const singleW = Math.round(CANONICAL_PAGE_WIDTH * scale);
  const singleH = Math.round(CANONICAL_PAGE_HEIGHT * scale);
  const gutterW = Math.round(4 * scale);

  canvas.width = singleW * 2 + gutterW;
  canvas.height = singleH;

  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ece9e1';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const leftCanvas = document.createElement('canvas');
  const rightCanvas = document.createElement('canvas');

  const renderSlot = async (
    target: HTMLCanvasElement,
    pageIndex: number | null
  ): Promise<boolean> => {
    if (pageIndex === null || pageIndex < 0 || pageIndex >= pages.length) return false;
    await renderPageToCanvas(target, pages[pageIndex], manuscript, face, totalPages, scale);
    return true;
  };

  const [hasLeft, hasRight] = await Promise.all([
    renderSlot(leftCanvas, spread.leftPageIndex),
    renderSlot(rightCanvas, spread.rightPageIndex),
  ]);

  if (hasLeft) {
    ctx.drawImage(leftCanvas, 0, 0, singleW, singleH);
  } else {
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(0, 0, singleW, singleH);
  }

  if (hasRight) {
    ctx.drawImage(rightCanvas, singleW + gutterW, 0, singleW, singleH);
  } else {
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(singleW + gutterW, 0, singleW, singleH);
  }

  // Subtle center spine crease / gutter shading so the two pages read as one open book
  const spineX = singleW + gutterW / 2;
  const shadowSpan = Math.round(34 * scale);
  const leftGrad = ctx.createLinearGradient(spineX - shadowSpan, 0, spineX, 0);
  leftGrad.addColorStop(0, 'rgba(30, 36, 43, 0)');
  leftGrad.addColorStop(0.85, 'rgba(30, 36, 43, 0.14)');
  leftGrad.addColorStop(1, 'rgba(30, 36, 43, 0.24)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(spineX - shadowSpan, 0, shadowSpan, singleH);

  const rightGrad = ctx.createLinearGradient(spineX, 0, spineX + shadowSpan, 0);
  rightGrad.addColorStop(0, 'rgba(30, 36, 43, 0.22)');
  rightGrad.addColorStop(0.15, 'rgba(30, 36, 43, 0.12)');
  rightGrad.addColorStop(1, 'rgba(30, 36, 43, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(spineX, 0, shadowSpan, singleH);
}
