import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, MM_TO_PX, MOCKUP_PAPER_OPTIONS } from '../data/catalog';
import { useStudioStore } from '../store/useStudioStore';
import type { HandwritingFace, Manuscript, PaperLineGrid, RuledLineGuide } from '../types/studio';
import {
  drawGlyphWord,
  measureGlyphWord,
  preloadGlyphSetImages,
} from './glyphEngine';
import {
  evalRuledLineSlope,
  evalRuledLineY,
  resolvePageLineGrid,
  type CustomMockupPageGrids,
} from './lineDetector';
import { findSecondaryFace, resolveWordFace } from './faceResolver';
import {
  drawWarpedImageToQuad,
  isIdentityQuad,
  mirrorQuadHorizontally,
} from './quadWarp';
import { computeFatigueSample } from './realismCurve';
import { parseMarkdownToBlocks, spansToPlainText, type DocBlock, type StyledSpan } from './markdownParser';
import {
  applyKeepOutsToSpan,
  applyPostPaperEffects,
  drawPaperBackground,
  getHandKeepOutRects,
  getMarginBoxPx,
  getMockupHandOverlayUrl,
  getMockupImageUrl,
  loadImageCached,
  shouldFlipMockupHorizontally,
} from './paperRenderer';
import { containsArabic, createSeededRng, detectTextDirection, hashString, hexToRgba } from './prng';

export interface WordToken {
  text: string;
  spaceAfter: boolean;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  highlight?: boolean;
  code?: boolean;
  width: number;
}

export interface RenderedLine {
  yOffset: number; // baseline y inside content box
  lineHeight: number;
  kind: 'heading' | 'paragraph' | 'blockquote' | 'list-item' | 'code';
  headingLevel?: number;
  direction: 'ltr' | 'rtl';
  words: WordToken[];
  bulletPrefix?: string;
  checked?: boolean;
  listIndent?: number;
  isFirstLineOfBlock?: boolean;
  isLastLineOfBlock?: boolean;
  /** Adjusted horizontal bounds when wrapping around a foreground hand overlay */
  lineLeft?: number;
  lineRightEdge?: number;
}

export interface PageLayoutItem {
  type: 'line';
  line: RenderedLine;
  y: number; // absolute y on canonical page (mid-page reference for ruled lines)
  ruledLine?: RuledLineGuide;
}

export interface PageHrItem {
  type: 'hr';
  y: number;
  left: number;
  width: number;
}

export interface PageTableItem {
  type: 'table';
  y: number;
  left: number;
  width: number;
  headers: StyledSpan[][];
  rows: StyledSpan[][][];
  rowHeight: number;
  direction: 'ltr' | 'rtl';
  ruledLine?: RuledLineGuide;
}

export interface PageCodeBoxItem {
  type: 'code-box';
  y: number;
  left: number;
  width: number;
  height: number;
  lines: string[];
  lineHeight: number;
  ruledLine?: RuledLineGuide;
}

export interface PageSignatureItem {
  type: 'signature';
  y: number;
  left: number;
  width: number;
  height: number;
  direction: 'ltr' | 'rtl';
  ruledLine?: RuledLineGuide;
}

export type PageDrawable =
  | PageLayoutItem
  | PageHrItem
  | PageTableItem
  | PageCodeBoxItem
  | PageSignatureItem;

export interface PaginatedPage {
  pageIndex: number;
  direction: 'ltr' | 'rtl';
  items: PageDrawable[];
  /** Shared ruled-line geometry when lines are snapped to page rules */
  lineGrid?: PaperLineGrid;
  /** Effective body font size used for this layout (auto-fitted to line spacing when enabled) */
  effectiveFontSize: number;
}

function getFontString(face: HandwritingFace, size: number, bold?: boolean, italic?: boolean, code?: boolean): string {
  const weight = bold ? '700' : '400';
  const style = italic ? 'italic' : 'normal';
  const family = code ? "'JetBrains Mono', monospace" : face.family;
  return `${style} ${weight} ${Math.round(size)}px ${family}`;
}

function tokenizeSpans(
  spans: StyledSpan[],
  ctx: CanvasRenderingContext2D,
  face: HandwritingFace,
  fontSize: number,
  letterSpacing: number,
  wordSpacing: number,
  secondaryFace?: HandwritingFace
): WordToken[] {
  const tokens: WordToken[] = [];
  for (const span of spans) {
    const segments = span.text.split(/(\s+)/);
    for (const seg of segments) {
      if (!seg) continue;
      if (/^\s+$/.test(seg)) {
        if (tokens.length > 0) tokens[tokens.length - 1].spaceAfter = true;
        if (seg.includes('\n')) {
          tokens.push({ text: '\n', spaceAfter: false, width: 0 });
        }
        continue;
      }
      const resolved = resolveWordFace(seg, face, secondaryFace, span.code);
      const tokenSize = (span.code ? fontSize * 0.78 : fontSize) * resolved.sizeScale;
      ctx.font = getFontString(resolved.face, tokenSize, span.bold, span.italic, span.code);
      // Do not inflate connected Arabic cursive words with Latin letterSpacing
      const isArabicTok = resolved.isArabic;
      const useGlyphSet = !span.code && !isArabicTok && Boolean(resolved.face.glyphSet);
      const measured = useGlyphSet
        ? measureGlyphWord(seg, ctx, tokenSize, letterSpacing, resolved.face.glyphSet!)
        : ctx.measureText(seg).width + (isArabicTok ? 0 : Math.max(0, seg.length - 1) * letterSpacing);
      tokens.push({
        text: seg,
        spaceAfter: false,
        bold: span.bold,
        italic: span.italic,
        strike: span.strike,
        underline: span.underline,
        highlight: span.highlight,
        code: span.code,
        width: measured + wordSpacing * 0.25,
      });
    }
  }
  return tokens;
}

/**
 * Compute the natural body font size for a manuscript when sitting on a ruled line grid.
 * When `autoSize` is enabled on photographed mockups, scales text proportionally to the
 * measured physical line spacing so letters sit neatly inside each ruled band.
 */
function resolveEffectiveFontSize(
  manuscript: Manuscript,
  face: HandwritingFace,
  lineGrid: PaperLineGrid | null
): number {
  const rawSize = manuscript.typography.fontSize;
  if (!lineGrid || !manuscript.typography.autoSize || manuscript.paper.category !== 'mockup') {
    return rawSize;
  }
  // Keep letters comfortably inside the physical ruled band so descenders never collide on tight photos
  const isArabicFace = face.script !== 'latin';
  const defaultBodyRatio = isArabicFace
    ? Math.min(0.82, Math.max(0.58, 1 / face.lineHeightFactor + 0.04))
    : Math.min(0.96, Math.max(0.68, 1 / face.lineHeightFactor + 0.1));
  const scriptScale = isArabicFace ? face.arabicSizeScale ?? 0.94 : 1;
  const fitted = Math.round(lineGrid.avgSpacing * defaultBodyRatio * scriptScale);
  return Math.max(15, Math.min(38, fitted));
}

/**
 * Paginate the active Manuscript's Markdown AST into crisp canonical pages.
 * When a ruled-line grid exists (built-in mockup, auto-detected custom photo, or flat ruled sheet),
 * every text line snaps directly onto a discrete ruled line index so writing never drifts off rules.
 */
export function paginateManuscript(
  manuscript: Manuscript,
  face: HandwritingFace,
  measureCtx: CanvasRenderingContext2D,
  customLineGrid?: PaperLineGrid | CustomMockupPageGrids | null
): PaginatedPage[] {
  const blocks: DocBlock[] = parseMarkdownToBlocks(manuscript.content);
  const globalDir =
    manuscript.direction === 'auto'
      ? detectTextDirection(manuscript.content)
      : manuscript.direction;

  const customMockups = useStudioStore.getState().customMockups;
  const secondaryFace = findSecondaryFace(
    face,
    manuscript.typography.secondaryFaceId,
    useStudioStore.getState().getAllFaces()
  );
  const rawBaseSize = manuscript.typography.fontSize;
  const rawBaseLineH = Math.max(24, rawBaseSize * manuscript.typography.lineHeight);
  const paraGap = Math.max(0, manuscript.typography.paragraphSpacing);

  const pages: PaginatedPage[] = [];
  let pageIndex = 0;
  let currentItems: PageDrawable[] = [];

  let box = getMarginBoxPx(manuscript.margins, pageIndex, manuscript.paper);
  let keepOuts = getHandKeepOutRects(manuscript.paper, pageIndex, customMockups);
  let lineGrid = resolvePageLineGrid(
    manuscript.paper,
    customMockups,
    pageIndex,
    globalDir,
    rawBaseLineH,
    box.top + rawBaseLineH * 0.85,
    customLineGrid
  );
  let baseSize = resolveEffectiveFontSize(manuscript, face, lineGrid);
  let baseLineH = lineGrid ? lineGrid.avgSpacing : rawBaseLineH;

  const findStartGridIdx = (
    pageBox: { top: number; bottom: number },
    activeGrid: PaperLineGrid | null,
    activeSize: number
  ): number => {
    if (!activeGrid) return 0;
    const minTopY = pageBox.top + activeSize * 0.35;
    const idx = activeGrid.lines.findIndex((ln) => ln.yMid >= minTopY);
    return idx >= 0 ? idx : 0;
  };

  const findLastGridIdx = (
    pageBox: { bottom: number },
    activeGrid: PaperLineGrid | null,
    activeSize: number
  ): number => {
    if (!activeGrid) return 0;
    const maxBottomY = CANONICAL_PAGE_HEIGHT - pageBox.bottom - activeSize * 0.2;
    let last = activeGrid.lines.length - 1;
    while (last > 0 && activeGrid.lines[last].yMid > maxBottomY) {
      last--;
    }
    return last;
  };

  let gridIdx = findStartGridIdx(box, lineGrid, baseSize);
  let lastGridIdx = findLastGridIdx(box, lineGrid, baseSize);
  // Start cleanly inside top paper margin when using free-flow (unruled) paper
  let y = lineGrid
    ? lineGrid.lines[gridIdx].yMid + lineGrid.baselineOffsetPx
    : box.top + baseLineH * 1.15;

  const syncYFromGrid = () => {
    if (lineGrid && gridIdx >= 0 && gridIdx < lineGrid.lines.length) {
      y = lineGrid.lines[gridIdx].yMid + lineGrid.baselineOffsetPx;
    }
  };

  const advanceToY = (targetY: number) => {
    if (!lineGrid) {
      y = targetY;
      return;
    }
    while (gridIdx < lineGrid.lines.length && lineGrid.lines[gridIdx].yMid + lineGrid.baselineOffsetPx < targetY) {
      gridIdx++;
    }
    syncYFromGrid();
  };

  const flushPage = () => {
    pages.push({
      pageIndex,
      direction: globalDir,
      items: currentItems,
      lineGrid: lineGrid ?? undefined,
      effectiveFontSize: baseSize,
    });
    pageIndex++;
    currentItems = [];
    box = getMarginBoxPx(manuscript.margins, pageIndex, manuscript.paper);
    keepOuts = getHandKeepOutRects(manuscript.paper, pageIndex, customMockups);
    lineGrid = resolvePageLineGrid(
      manuscript.paper,
      customMockups,
      pageIndex,
      globalDir,
      rawBaseLineH,
      box.top + rawBaseLineH * 0.85,
      customLineGrid
    );
    baseSize = resolveEffectiveFontSize(manuscript, face, lineGrid);
    baseLineH = lineGrid ? lineGrid.avgSpacing : rawBaseLineH;
    gridIdx = findStartGridIdx(box, lineGrid, baseSize);
    lastGridIdx = findLastGridIdx(box, lineGrid, baseSize);
    y = lineGrid
      ? lineGrid.lines[gridIdx].yMid + lineGrid.baselineOffsetPx
      : box.top + baseLineH * 1.15;
  };

  const ensureSpace = (needed: number) => {
    if (lineGrid) {
      if (gridIdx > lastGridIdx && currentItems.length > 0) {
        flushPage();
      }
      return;
    }
    if (y + needed > CANONICAL_PAGE_HEIGHT - box.bottom && currentItems.length > 0) {
      flushPage();
    }
  };

  const ensureVerticalSpace = (heightPx: number) => {
    if (y + heightPx > CANONICAL_PAGE_HEIGHT - box.bottom && currentItems.length > 0) {
      flushPage();
    }
  };

  for (const block of blocks) {
    if (block.kind === 'page-break') {
      // Avoid creating nearly empty orphan pages (e.g. a lone "during silence." line before a PDF page break).
      // Cover pages with headings are still honored as explicit breaks.
      const hasHeading = currentItems.some((it) => it.type === 'line' && it.line.kind === 'heading');
      const isTinyOrphan = currentItems.length <= 2 && !hasHeading;
      if (currentItems.length > 0 && !isTinyOrphan) {
        flushPage();
      }
      continue;
    }

    if (block.kind === 'hr') {
      ensureVerticalSpace(baseLineH * 0.8);
      const hrY = y - baseLineH * 0.2;
      const span = applyKeepOutsToSpan(box.left, box.left + box.width, hrY - 6, hrY + 6, keepOuts);
      currentItems.push({ type: 'hr', y: hrY, left: span.left, width: span.width });
      if (lineGrid) {
        gridIdx += 1;
        syncYFromGrid();
      } else {
        y += baseLineH * 0.85 + paraGap * 0.5;
      }
      continue;
    }

    if (block.kind === 'signature') {
      const sigH = Math.max(58, baseLineH * 2.1);
      ensureVerticalSpace(sigH);
      const startY = y - baseLineH * 0.3;
      const span = applyKeepOutsToSpan(box.left, box.left + box.width, startY, startY + sigH, keepOuts);
      const ruledLine = lineGrid ? lineGrid.lines[Math.min(gridIdx, lineGrid.lines.length - 1)] : undefined;
      currentItems.push({
        type: 'signature',
        y: startY,
        left: span.left,
        width: Math.min(240, span.width * 0.52),
        height: sigH,
        direction: globalDir,
        ruledLine,
      });
      advanceToY(startY + sigH + (lineGrid ? baseLineH * 0.25 : paraGap));
      continue;
    }

    if (block.kind === 'code') {
      const codeSize = Math.max(12, baseSize * 0.62);
      const codeLineH = codeSize * 1.5;
      const rawLines = block.text.split('\n');
      const boxH = rawLines.length * codeLineH + 24;
      ensureVerticalSpace(boxH);
      const startY = y - baseLineH * 0.55;
      const span = applyKeepOutsToSpan(box.left, box.left + box.width, startY, startY + boxH, keepOuts);
      const ruledLine = lineGrid ? lineGrid.lines[Math.min(gridIdx, lineGrid.lines.length - 1)] : undefined;
      currentItems.push({
        type: 'code-box',
        y: startY,
        left: span.left,
        width: span.width,
        height: boxH,
        lines: rawLines,
        lineHeight: codeLineH,
        ruledLine,
      });
      advanceToY(startY + boxH + (lineGrid ? baseLineH * 0.35 : paraGap));
      continue;
    }

    if (block.kind === 'table') {
      const rowH = Math.max(26, baseLineH * (lineGrid ? 1 : 0.92));
      const totalH = (block.rows.length + 1) * rowH + 12;
      ensureVerticalSpace(totalH);
      const startY = y - baseLineH * 0.55;
      const span = applyKeepOutsToSpan(box.left, box.left + box.width, startY, startY + totalH, keepOuts);
      const ruledLine = lineGrid ? lineGrid.lines[Math.min(gridIdx, lineGrid.lines.length - 1)] : undefined;
      currentItems.push({
        type: 'table',
        y: startY,
        left: span.left,
        width: span.width,
        headers: block.headers,
        rows: block.rows,
        rowHeight: rowH,
        direction: globalDir,
        ruledLine,
      });
      advanceToY(startY + totalH + (lineGrid ? baseLineH * 0.45 : paraGap * 1.1));
      continue;
    }

    // Text-based blocks
    const isHeading = block.kind === 'heading';
    const isQuote = block.kind === 'blockquote';
    const isList = block.kind === 'list-item';

    const isDenseRuled = Boolean(lineGrid && lineGrid.avgSpacing < 34);
    const scaleFactor =
      isHeading
        ? block.level === 1
          ? lineGrid
            ? isDenseRuled
              ? 1.12
              : 1.18
            : 1.32
          : block.level === 2
            ? lineGrid
              ? isDenseRuled
                ? 1.05
                : 1.1
              : 1.16
            : lineGrid
              ? 1.03
              : 1.06
        : 1;
    const size = baseSize * scaleFactor;
    const lineH = lineGrid
      ? baseLineH
      : isHeading
        ? baseLineH * (block.level === 1 ? 1.25 : 1.12)
        : baseLineH;
    const blockDir = containsArabic(spansToPlainText(block.spans)) ? 'rtl' : globalDir;

    const listIndent = isList ? (block.indent ?? 0) * 22 : 0;
    const indent = (isQuote ? 26 : isList ? 28 : 0) + listIndent;
    // Reserve breathing room for per-word spacing/scale jitter so words never clip at the right margin
    const r = manuscript.realism;
    const jitterReserve = 12 + r.scaleJitter * 14 + (r.corrections ? 28 : 0);

    measureCtx.font = getFontString(face, size, isHeading);
    const spaceW = Math.max(5, measureCtx.measureText(' ').width + manuscript.typography.wordSpacing);
    const worstCaseSpaceW = spaceW + r.spacingJitter * 2.2;
    const tokens = tokenizeSpans(
      block.spans,
      measureCtx,
      face,
      size,
      manuscript.typography.letterSpacing,
      manuscript.typography.wordSpacing,
      secondaryFace
    );
    if (isHeading && currentItems.length > 0 && !lineGrid) {
      y += paraGap * 0.6;
    }

    // Wrap tokens line-by-line so lines overlapping a foreground hand corner narrow cleanly
    // instead of being hidden behind fingers/thumb.
    let tokenCursor = 0;
    let lineIdxInBlock = 0;
    const isLineLast = (endIdx: number) => endIdx >= tokens.length;

    while (tokenCursor < tokens.length) {
      // Reserve full descender + baseline jitter clearance so bottom lines never cross the paper edge
      ensureSpace(size * 0.55 + r.baselineJitter * 6);
      const ruledLine = lineGrid ? lineGrid.lines[Math.min(gridIdx, lineGrid.lines.length - 1)] : undefined;
      const lineY = ruledLine ? ruledLine.yMid + (lineGrid?.baselineOffsetPx ?? 0) : y;
      const span = applyKeepOutsToSpan(
        box.left,
        box.left + box.width,
        lineY - size * 0.95,
        lineY + size * 0.35,
        keepOuts
      );
      const lineMaxW = Math.max(96, span.width - indent - jitterReserve);

      // Consume tokens that fit on this line
      const lineWords: WordToken[] = [];
      let lineW = 0;
      let hitNewline = false;
      while (tokenCursor < tokens.length) {
        const tok = tokens[tokenCursor];
        if (tok.text === '\n') {
          tokenCursor++;
          hitNewline = true;
          break;
        }
        const nextW = tok.width + (lineWords.length > 0 ? worstCaseSpaceW : 0);
        if (lineWords.length > 0 && lineW + nextW > lineMaxW) {
          break;
        }
        lineWords.push(tok);
        lineW += nextW;
        tokenCursor++;
      }

      if (lineWords.length === 0 && !hitNewline) {
        // Safety guard against infinite loop on empty tokens
        tokenCursor++;
        continue;
      }

      const isLast = isLineLast(tokenCursor);
      currentItems.push({
        type: 'line',
        y: lineY,
        ruledLine,
        line: {
          yOffset: lineY,
          lineHeight: lineH,
          kind: block.kind,
          headingLevel: isHeading ? block.level : undefined,
          direction: blockDir,
          words: lineWords,
          bulletPrefix:
            isList && lineIdxInBlock === 0
              ? block.checked !== undefined
                ? undefined
                : block.ordered
                  ? `${block.index}.`
                  : '•'
              : undefined,
          checked: isList && lineIdxInBlock === 0 ? block.checked : undefined,
          listIndent: isList ? block.indent : undefined,
          isFirstLineOfBlock: lineIdxInBlock === 0,
          isLastLineOfBlock: isLast,
          lineLeft: span.left,
          lineRightEdge: span.rightEdge,
        },
      });
      lineIdxInBlock++;
      if (lineGrid) {
        gridIdx++;
        syncYFromGrid();
      } else {
        y += lineH;
      }
    }

    if (lineGrid) {
      // Reserve an extra line under H1 headings on dense photographed rules so tall Arabic strokes never collide
      const extraHeadingBreath =
        isHeading && block.level === 1 && lineGrid.avgSpacing < 32 && gridIdx < lastGridIdx;
      const skipBlankLine =
        extraHeadingBreath ||
        (!isList && paraGap >= 14 && (isHeading || gridIdx < lastGridIdx));
      if (skipBlankLine) {
        gridIdx++;
        syncYFromGrid();
      }
    } else {
      y += isList ? paraGap * 0.35 : paraGap;
    }
  }

  if (currentItems.length > 0 || pages.length === 0) {
    pages.push({
      pageIndex,
      direction: globalDir,
      items: currentItems,
      lineGrid: lineGrid ?? undefined,
      effectiveFontSize: baseSize,
    });
  }

  return pages;
}

function drawWobblyLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rng: () => number,
  amplitude: number,
  overshoot = 0
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  // Unit direction & perpendicular normal so wobble works for horizontal, vertical & diagonal lines
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  // Subtle endpoint overshoot like a pen stroke starting/ending slightly past the corner
  const startExt = overshoot > 0 ? (rng() - 0.3) * overshoot : 0;
  const endExt = overshoot > 0 ? (rng() - 0.3) * overshoot : 0;
  const sx = x1 - ux * startExt;
  const sy = y1 - uy * startExt;
  const ex = x2 + ux * endExt;
  const ey = y2 + uy * endExt;

  const totalLen = Math.hypot(ex - sx, ey - sy);
  const segs = Math.max(3, Math.round(totalLen / 34));
  // Gentle overall bow so strokes never look ruler-straight
  const bow = (rng() - 0.5) * amplitude * 1.45;
  const startDrift = (rng() - 0.5) * amplitude * 0.7;
  const endDrift = (rng() - 0.5) * amplitude * 0.7;

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const baseOff = startDrift * (1 - t) + endDrift * t + Math.sin(t * Math.PI) * bow;
    const jitter = (rng() - 0.5) * amplitude * 0.9;
    const off = baseOff + jitter;
    pts.push({
      x: sx + (ex - sx) * t + nx * off,
      y: sy + (ey - sy) * t + ny * off,
    });
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

export async function renderPageToCanvas(
  canvas: HTMLCanvasElement,
  page: PaginatedPage,
  manuscript: Manuscript,
  face: HandwritingFace,
  totalPages: number,
  scale = 1
): Promise<void> {
  const W = CANONICAL_PAGE_WIDTH;
  const H = CANONICAL_PAGE_HEIGHT;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);

  const mainCtx = canvas.getContext('2d')!;
  mainCtx.setTransform(scale, 0, 0, scale, 0, 0);

  const box = getMarginBoxPx(manuscript.margins, page.pageIndex, manuscript.paper);
  const baseSize = page.effectiveFontSize || manuscript.typography.fontSize;
  const rawBaseLineH = Math.max(24, manuscript.typography.fontSize * manuscript.typography.lineHeight);
  const lineGrid = page.lineGrid;
  const baseLineH = lineGrid ? lineGrid.avgSpacing : rawBaseLineH;
  const customMockups = useStudioStore.getState().customMockups;
  const signatureDataUrl = useStudioStore.getState().signatureDataUrl;
  const hasSignatureItem = page.items.some((it) => it.type === 'signature');
  const secondaryFace = findSecondaryFace(
    face,
    manuscript.typography.secondaryFaceId,
    useStudioStore.getState().getAllFaces()
  );
  const mockupUrl = getMockupImageUrl(manuscript.paper, customMockups, page.pageIndex, page.direction);
  const handOverlayUrl = getMockupHandOverlayUrl(manuscript.paper);
  const flipX = shouldFlipMockupHorizontally(manuscript.paper, page.pageIndex, customMockups);
  const [mockupImg, handOverlayImg, signatureImg] = await Promise.all([
    mockupUrl ? loadImageCached(mockupUrl) : Promise.resolve(null),
    handOverlayUrl ? loadImageCached(handOverlayUrl) : Promise.resolve(null),
    hasSignatureItem && signatureDataUrl ? loadImageCached(signatureDataUrl) : Promise.resolve(null),
    face.glyphSet ? preloadGlyphSetImages(face.glyphSet) : Promise.resolve(),
    secondaryFace?.glyphSet ? preloadGlyphSetImages(secondaryFace.glyphSet) : Promise.resolve(),
  ]);

  // 1. Paper background (alternates Right → Left → Right → Left like a real open notebook!)
  drawPaperBackground(mainCtx, manuscript.paper, rawBaseLineH, box.top + rawBaseLineH * 0.85, page.direction, mockupImg, flipX);

  // Use multiply blending on photographed notebook mockups so ink absorbs naturally into paper grain & lighting
  const useMultiplyInk = manuscript.paper.category === 'mockup';

  // Render ink to a dedicated offscreen canvas for photographed mockups so we can apply
  // subtle camera-lens softness and ink grain matching the photo's real optical quality
  // (preventing crisp vector text from looking pasted on top of a softer photograph).
  let inkCanvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D = mainCtx;
  if (useMultiplyInk) {
    inkCanvas = document.createElement('canvas');
    inkCanvas.width = canvas.width;
    inkCanvas.height = canvas.height;
    ctx = inkCanvas.getContext('2d')!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  // Deterministic RNG unique to this manuscript seed + page index
  const rng = createSeededRng((manuscript.seed ^ hashString(`page_${page.pageIndex}`)) >>> 0);
  const r = manuscript.realism;
  const ink = manuscript.typography.inkColor;

  ctx.textBaseline = 'alphabetic';
  ctx.save();

  // Helper to resolve curved Y & local angle along the printed ruled line at any canonical X
  const getPointOnLine = (
    ruledLine: RuledLineGuide | undefined,
    fallbackY: number,
    x: number,
    isArabicLine = false
  ): { y: number; angle: number } => {
    const extraOffset = isArabicLine ? face.arabicBaselineOffsetPx ?? -3 : 0;
    if (!lineGrid || !ruledLine) return { y: fallbackY + extraOffset, angle: 0 };
    const ly = evalRuledLineY(lineGrid, ruledLine, x, flipX) + lineGrid.baselineOffsetPx + extraOffset;
    const slope = evalRuledLineSlope(lineGrid, ruledLine, x, flipX);
    return { y: ly, angle: Math.atan(slope) };
  };

  // 2. Draw paginated items
  for (const item of page.items) {
    if (item.type === 'hr') {
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 1.6;
      drawWobblyLine(ctx, item.left, item.y, item.left + item.width, item.y, rng, 2.2);
      ctx.restore();
      continue;
    }

    if (item.type === 'signature') {
      ctx.save();
      const anchorX =
        item.direction === 'rtl'
          ? CANONICAL_PAGE_WIDTH - box.right - item.width
          : item.left;
      const midX = anchorX + item.width / 2;
      const pt = getPointOnLine(item.ruledLine, item.y + item.height * 0.72, midX, item.direction === 'rtl');
      if (Math.abs(pt.angle) > 0.002) {
        ctx.translate(midX, item.y + item.height / 2);
        ctx.rotate(pt.angle);
        ctx.translate(-midX, -(item.y + item.height / 2));
      }

      if (signatureImg && signatureImg.naturalWidth > 0 && signatureImg.naturalHeight > 0) {
        const aspect = signatureImg.naturalWidth / signatureImg.naturalHeight;
        let drawW = item.width;
        let drawH = drawW / aspect;
        if (drawH > item.height) {
          drawH = item.height;
          drawW = drawH * aspect;
        }
        const tint = document.createElement('canvas');
        tint.width = Math.max(1, Math.round(signatureImg.naturalWidth));
        tint.height = Math.max(1, Math.round(signatureImg.naturalHeight));
        const tctx = tint.getContext('2d')!;
        tctx.drawImage(signatureImg, 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = ink;
        tctx.fillRect(0, 0, tint.width, tint.height);

        ctx.globalAlpha = useMultiplyInk ? 0.88 : 0.94;
        ctx.drawImage(tint, anchorX, item.y + item.height - drawH, drawW, drawH);
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = hexToRgba(ink, 0.38);
        ctx.lineWidth = 1.4;
        ctx.strokeRect(anchorX, item.y + 4, item.width, item.height - 8);
        ctx.setLineDash([]);
        ctx.font = `600 13px 'Inter', system-ui, sans-serif`;
        ctx.fillStyle = hexToRgba(ink, 0.55);
        ctx.textAlign = 'center';
        ctx.direction = 'ltr';
        ctx.fillText('[[signature]] — Custom Studio', anchorX + item.width / 2, item.y + item.height / 2 + 4);
      }
      ctx.restore();
      continue;
    }

    if (item.type === 'code-box') {
      ctx.save();
      if (lineGrid && item.ruledLine) {
        const midX = item.left + item.width / 2;
        const slope = evalRuledLineSlope(lineGrid, item.ruledLine, midX, flipX);
        const angle = Math.atan(slope);
        if (Math.abs(angle) > 0.002) {
          ctx.translate(midX, item.y + item.height / 2);
          ctx.rotate(angle);
          ctx.translate(-midX, -(item.y + item.height / 2));
        }
      }
      // Transparent by default so the paper shows through; only tint if user picks a color
      if (manuscript.paper.codeBoxTint) {
        ctx.fillStyle = hexToRgba(manuscript.paper.codeBoxTint, 0.22);
        ctx.fillRect(item.left + 1, item.y + 1, item.width - 2, item.height - 2);
      }
      // Imperfect hand-drawn border instead of a rigid rounded rectangle
      const lineWobble = 1.6 + r.level * 1.8;
      ctx.strokeStyle = hexToRgba(ink, 0.45);
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      drawWobblyLine(ctx, item.left, item.y, item.left + item.width, item.y, rng, lineWobble, 2.2);
      drawWobblyLine(ctx, item.left, item.y + item.height, item.left + item.width, item.y + item.height, rng, lineWobble, 2.2);
      drawWobblyLine(ctx, item.left, item.y, item.left, item.y + item.height, rng, lineWobble, 2.2);
      drawWobblyLine(ctx, item.left + item.width, item.y, item.left + item.width, item.y + item.height, rng, lineWobble, 2.2);

      const codeSize = Math.max(13, baseSize * 0.62);
      ctx.font = `400 ${Math.round(codeSize)}px 'JetBrains Mono', monospace`;
      ctx.fillStyle = hexToRgba(ink, 0.9);
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      item.lines.forEach((cl, i) => {
        ctx.fillText(cl, item.left + 14, item.y + 18 + (i + 0.72) * item.lineHeight);
      });
      ctx.restore();
      continue;
    }

    if (item.type === 'table') {
      ctx.save();
      const cols = Math.max(1, item.headers.length);
      const colW = item.width / cols;
      const totalH = (item.rows.length + 1) * item.rowHeight;
      if (lineGrid && item.ruledLine) {
        const midX = item.left + item.width / 2;
        const slope = evalRuledLineSlope(lineGrid, item.ruledLine, midX, flipX);
        const angle = Math.atan(slope);
        if (Math.abs(angle) > 0.002) {
          ctx.translate(midX, item.y + totalH / 2);
          ctx.rotate(angle);
          ctx.translate(-midX, -(item.y + totalH / 2));
        }
      }

      // Optional tint washes (transparent by default so head & body match the paper)
      if (manuscript.paper.tableHeaderTint) {
        ctx.fillStyle = hexToRgba(manuscript.paper.tableHeaderTint, 0.24);
        ctx.fillRect(item.left + 1, item.y + 1, item.width - 2, item.rowHeight - 2);
      }
      if (manuscript.paper.tableBodyTint && item.rows.length > 0) {
        ctx.fillStyle = hexToRgba(manuscript.paper.tableBodyTint, 0.18);
        ctx.fillRect(
          item.left + 1,
          item.y + item.rowHeight + 1,
          item.width - 2,
          item.rows.length * item.rowHeight - 2
        );
      }

      // Outer border + inner horizontal & vertical lines (imperfect hand-drawn strokes)
      const lineWobble = 1.6 + r.level * 1.8;
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      for (let ri = 0; ri <= item.rows.length + 1; ri++) {
        const ly = item.y + ri * item.rowHeight;
        drawWobblyLine(ctx, item.left, ly, item.left + item.width, ly, rng, lineWobble, 1.8);
      }
      for (let ci = 0; ci <= cols; ci++) {
        const lx = item.left + ci * colW;
        drawWobblyLine(ctx, lx, item.y, lx, item.y + totalH, rng, lineWobble, 1.8);
      }

      // Draw styled cell contents (supports bold/italic/underline/highlight/strike/code & custom Glyph Sets)
      const cellSize = Math.max(14, baseSize * 0.8);
      const drawRow = (cells: StyledSpan[][], ri: number, isHeader: boolean) => {
        cells.forEach((spans, ci) => {
          const isRtlCell = item.direction === 'rtl';
          const colIdx = isRtlCell ? cols - 1 - ci : ci;
          const cellLeft = item.left + colIdx * colW + 10;
          const maxCellW = Math.max(20, colW - 20);
          const cy = item.y + ri * item.rowHeight + item.rowHeight * 0.68;
          const tokens = tokenizeSpans(
            spans,
            ctx,
            face,
            cellSize,
            manuscript.typography.letterSpacing,
            manuscript.typography.wordSpacing,
            secondaryFace
          );
          const spaceW = Math.max(4, cellSize * 0.26);
          const totalW =
            tokens.reduce((acc, tk, idx) => acc + tk.width + (tk.spaceAfter && idx < tokens.length - 1 ? spaceW : 0), 0);
          const fitScale = totalW > maxCellW ? maxCellW / totalW : 1;

          ctx.save();
          ctx.beginPath();
          ctx.rect(item.left + colIdx * colW + 2, item.y + ri * item.rowHeight + 1, colW - 4, item.rowHeight - 2);
          ctx.clip();

          let cursorX = isRtlCell
            ? item.left + colIdx * colW + colW - 10
            : cellLeft;

          for (const tk of tokens) {
            if (tk.text === '\n') continue;
            const resolved = resolveWordFace(tk.text, face, secondaryFace, tk.code);
            const drawSize = (tk.code ? cellSize * 0.78 : cellSize) * resolved.sizeScale * fitScale;
            const drawY = cy + resolved.baselineOffsetPx * fitScale;
            const isBold = isHeader || Boolean(tk.bold);
            const isArabicTok = resolved.isArabic;
            const useGlyphSet = !tk.code && !isArabicTok && Boolean(resolved.face.glyphSet);
            const tkW = tk.width * fitScale;
            const drawX = isRtlCell ? cursorX - tkW : cursorX;

            if (tk.highlight) {
              ctx.save();
              ctx.fillStyle = hexToRgba('#f2d65c', 0.36);
              ctx.fillRect(drawX - 2, drawY - drawSize * 0.85, tkW + 4, drawSize * 1.12);
              ctx.restore();
            }

            ctx.font = getFontString(resolved.face, drawSize, isBold, tk.italic, tk.code);
            ctx.fillStyle = hexToRgba(ink, isHeader ? 0.96 : 0.88);
            ctx.direction = isArabicTok ? 'rtl' : 'ltr';
            ctx.textAlign = 'left';
            if (useGlyphSet && resolved.face.glyphSet) {
              drawGlyphWord(
                ctx,
                tk.text,
                drawX,
                drawY,
                drawSize,
                manuscript.typography.letterSpacing * fitScale,
                ink,
                isHeader ? 0.96 : 0.88,
                isBold,
                resolved.face.glyphSet,
                rng,
                0
              );
            } else {
              ctx.fillText(tk.text, drawX, drawY);
            }

            if (tk.underline) {
              ctx.save();
              ctx.strokeStyle = hexToRgba(ink, 0.72);
              ctx.lineWidth = 1.2;
              drawWobblyLine(ctx, drawX, cy + 3, drawX + tkW, cy + 3, rng, 0.9);
              ctx.restore();
            }
            if (tk.strike) {
              ctx.save();
              ctx.strokeStyle = hexToRgba(ink, 0.72);
              ctx.lineWidth = 1.3;
              drawWobblyLine(ctx, drawX, cy - drawSize * 0.28, drawX + tkW, cy - drawSize * 0.28, rng, 0.9);
              ctx.restore();
            }

            const step = tkW + (tk.spaceAfter ? spaceW * fitScale : 0);
            cursorX = isRtlCell ? cursorX - step : cursorX + step;
          }
          ctx.restore();
        });
      };

      drawRow(item.headers, 0, true);
      item.rows.forEach((row, ri) => drawRow(row, ri + 1, false));
      ctx.restore();
      continue;
    }

    // Standard handwritten line
    const line = item.line;
    const isRtl = line.direction === 'rtl';
    const effLeft = line.lineLeft ?? box.left;
    const effRightEdge = line.lineRightEdge ?? CANONICAL_PAGE_WIDTH - box.right;
    const indent = (line.kind === 'blockquote' ? 26 : line.kind === 'list-item' ? 28 : 0) + (line.listIndent ?? 0) * 22;
    const isHeading = line.kind === 'heading';
    const scaleFactor =
      isHeading
        ? line.headingLevel === 1
          ? lineGrid
            ? 1.18
            : 1.32
          : line.headingLevel === 2
            ? lineGrid
              ? 1.1
              : 1.16
            : lineGrid
              ? 1.04
              : 1.06
        : 1;
    const fontSize = baseSize * scaleFactor;

    // Tight line-level baseline drift when snapped to printed rules so ink hugs the line like real writing
    const lineDrift = lineGrid
      ? (rng() - 0.5) * r.baselineJitter * 1.1
      : (rng() - 0.5) * r.baselineJitter * 2.4;

    // Blockquote hand-drawn vertical bar
    if (line.kind === 'blockquote') {
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 3;
      const bx = isRtl ? effRightEdge - 8 : effLeft + 8;
      const bPt = getPointOnLine(item.ruledLine, item.y, bx, isRtl);
      ctx.beginPath();
      ctx.moveTo(bx + (rng() - 0.5) * 1.2, bPt.y - fontSize * 0.85);
      ctx.lineTo(bx + (rng() - 0.5) * 1.2, bPt.y + fontSize * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    // List bullet or hand-drawn checkbox
    if (line.kind === 'list-item' && line.isFirstLineOfBlock) {
      ctx.save();
      const bx = isRtl ? effRightEdge - 16 : effLeft + 6;
      const bPt = getPointOnLine(item.ruledLine, item.y, bx, isRtl);
      if (line.checked !== undefined) {
        // Hand-drawn checkbox
        const sz = Math.min(18, fontSize * 0.56);
        const topY = bPt.y - sz * 0.85;
        ctx.strokeStyle = hexToRgba(ink, 0.82);
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(bx + (rng() - 0.5), topY);
        ctx.lineTo(bx + sz + (rng() - 0.5), topY + (rng() - 0.5));
        ctx.lineTo(bx + sz + (rng() - 0.5), topY + sz + (rng() - 0.5));
        ctx.lineTo(bx + (rng() - 0.5), topY + sz + (rng() - 0.5));
        ctx.closePath();
        ctx.stroke();
        if (line.checked) {
          ctx.strokeStyle = '#1e5b3f';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(bx + 2, topY + sz * 0.5);
          ctx.lineTo(bx + sz * 0.44, topY + sz * 0.85);
          ctx.lineTo(bx + sz + 3, topY - 2);
          ctx.stroke();
        }
      } else if (line.bulletPrefix) {
        ctx.font = getFontString(face, fontSize, true);
        ctx.fillStyle = hexToRgba(ink, 0.9);
        ctx.direction = line.direction;
        ctx.textAlign = isRtl ? 'right' : 'left';
        ctx.fillText(line.bulletPrefix, bx + (isRtl ? 10 : 0), bPt.y + lineDrift);
      }
      ctx.restore();
    }

    // Draw words with deterministic realism micro-jitter anchored to the page's exact ruled line
    ctx.font = getFontString(face, fontSize, isHeading);
    const spaceWidth = Math.max(5, ctx.measureText(' ').width + manuscript.typography.wordSpacing);

    let cursorX = isRtl
      ? effRightEdge - indent
      : effLeft + indent;

    const lineStartX = cursorX;
    let lineEndX = cursorX;

    const lineProgressY = Math.max(
      0,
      Math.min(1, (item.y - box.top) / Math.max(1, CANONICAL_PAGE_HEIGHT - box.top - box.bottom))
    );
    const fatigue = computeFatigueSample(
      r.fatigue,
      page.pageIndex,
      totalPages,
      lineProgressY,
      manuscript.seed
    );

    for (let wi = 0; wi < line.words.length; wi++) {
      const w = line.words[wi];
      const resolved = resolveWordFace(w.text, face, secondaryFace, w.code);
      const wordFace = resolved.face;
      const isArabicWord = resolved.isArabic || (isRtl && !w.code && !/[A-Za-z]/.test(w.text));
      const arabicStyle = isArabicWord ? wordFace.arabicStyle ?? 'naskh' : undefined;
      const wSize =
        (w.code ? fontSize * 0.78 : fontSize) *
        resolved.sizeScale *
        (1 + (rng() - 0.5) * r.scaleJitter * fatigue.scaleMult * (isArabicWord ? 0.055 : 0.09));

      // Dedicated Arabic pen-flow physics:
      // - Softer vertical bounce and slant so cursive script stays cohesive
      // - Subtle right-to-left cascading step for Ruqaa handwriting
      const ruqaaCascade = arabicStyle === 'ruqaa' ? (wi % 3 === 1 ? 0.65 : wi % 3 === 2 ? -0.35 : 0) : 0;
      const yJitter =
        (isArabicWord ? lineDrift * 0.6 : lineDrift) +
        fatigue.baselineDriftPx * (isArabicWord ? 0.65 : 1) +
        resolved.baselineOffsetPx +
        ruqaaCascade +
        (rng() - 0.5) *
          r.baselineJitter *
          fatigue.baselineMult *
          (lineGrid ? (isArabicWord ? 1.2 : 2.0) : isArabicWord ? 2.6 : 4.4);
      const angle =
        (rng() - 0.5) *
          r.slantJitter *
          fatigue.slantMult *
          (lineGrid ? (isArabicWord ? 0.011 : 0.024) : isArabicWord ? 0.016 : 0.036) +
        fatigue.slantBiasRad * (isArabicWord ? 0.5 : 1) +
        (arabicStyle === 'ruqaa' ? 0.012 : 0);
      const gapJitter =
        (rng() - 0.5) * r.spacingJitter * fatigue.spacingMult * (isArabicWord ? 3.2 : 5.2);
      const alpha = Math.max(
        0.72,
        Math.min(
          useMultiplyInk ? 0.98 : 1,
          ((useMultiplyInk ? 0.94 : 0.96) - rng() * r.opacityJitter * 0.16) * fatigue.inkAlphaMult
        )
      );

      // Occasional handwritten crossed-out correction
      const shouldCorrect =
        r.corrections &&
        !isHeading &&
        !w.code &&
        w.text.length >= 4 &&
        wi > 0 &&
        rng() < 0.038;

      if (shouldCorrect) {
        const typo = w.text.slice(0, -1) + (isRtl ? 'م' : 'r');
        ctx.save();
        ctx.font = getFontString(wordFace, wSize, w.bold, w.italic);
        const tw = ctx.measureText(typo).width;
        const tx = isRtl ? cursorX - tw / 2 : cursorX + tw / 2;
        const tPt = getPointOnLine(item.ruledLine, item.y, tx, isArabicWord);
        ctx.translate(tx, tPt.y + yJitter);
        ctx.rotate(tPt.angle + angle);
        ctx.fillStyle = hexToRgba(ink, alpha * 0.75);
        ctx.direction = line.direction;
        ctx.textAlign = 'center';
        ctx.fillText(typo, 0, 0);
        // Quick pen strike-through
        ctx.strokeStyle = hexToRgba(ink, 0.85);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-tw / 2 - 2, -wSize * 0.24);
        ctx.lineTo(tw / 2 + 2, -wSize * 0.2 + (rng() - 0.5) * 3);
        ctx.stroke();
        ctx.restore();
        const adv = tw + spaceWidth + 2;
        cursorX += isRtl ? -adv : adv;
      }

      // Draw actual word along the exact curved ruled line at centerX
      ctx.save();
      ctx.font = getFontString(wordFace, wSize, isHeading || w.bold, w.italic, w.code);
      const drawW = w.width;
      const centerX = isRtl ? cursorX - drawW / 2 : cursorX + drawW / 2;
      const wPt = getPointOnLine(item.ruledLine, item.y, centerX, isArabicWord);

      // Marker highlight (==text==)
      if (w.highlight) {
        ctx.fillStyle = 'rgba(236, 214, 109, 0.52)';
        const hx = isRtl ? cursorX - drawW - 3 : cursorX - 3;
        ctx.fillRect(hx, wPt.y - wSize * (isArabicWord ? 0.88 : 0.78) + yJitter, drawW + 6, wSize * (isArabicWord ? 1.16 : 0.98));
      }

      // Inline code pill
      if (w.code) {
        ctx.fillStyle = hexToRgba('#2b3340', 0.08);
        const cx = isRtl ? cursorX - drawW - 2 : cursorX - 2;
        ctx.fillRect(cx, wPt.y - wSize * 0.8 + yJitter, drawW + 4, wSize * 1.05);
      }

      ctx.translate(centerX, wPt.y + yJitter);
      ctx.rotate(wPt.angle + angle);
      ctx.fillStyle = hexToRgba(ink, w.bold || isHeading ? Math.min(1, alpha + 0.05) : alpha);
      ctx.direction = isArabicWord ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';

      // Subtle ballpoint ink bleed micro-halo when paper grain is active or on photographed mockups
      if ((r.paperGrain || useMultiplyInk) && !w.code) {
        ctx.shadowColor = hexToRgba(ink, useMultiplyInk ? 0.34 : 0.22);
        ctx.shadowBlur = useMultiplyInk ? 0.85 : 0.55;
      }

      // Custom Glyph Set (user's own handwriting alpha masks) for Latin non-code words
      const useGlyphSet = Boolean(wordFace.glyphSet) && !containsArabic(w.text) && !w.code;
      const isLatinWord = !containsArabic(w.text) && !w.code && w.text.length >= 2 && r.baselineJitter > 0.12;
      if (useGlyphSet) {
        drawGlyphWord(
          ctx,
          w.text,
          -drawW / 2,
          0,
          wSize,
          manuscript.typography.letterSpacing,
          ink,
          w.bold || isHeading ? Math.min(1, alpha + 0.05) : alpha,
          Boolean(w.bold || isHeading),
          wordFace.glyphSet!,
          rng,
          r.baselineJitter * fatigue.baselineMult * (lineGrid ? 1.2 : 2.1)
        );
      } else if (isLatinWord) {
        ctx.textAlign = 'left';
        let charX = -drawW / 2;
        for (let ci = 0; ci < w.text.length; ci++) {
          const ch = w.text[ci];
          const cw = ctx.measureText(ch).width;
          const cyOff = (rng() - 0.5) * r.baselineJitter * fatigue.baselineMult * (lineGrid ? 1.2 : 2.1);
          ctx.fillText(ch, charX, cyOff);
          if (w.bold || isHeading) {
            ctx.fillText(ch, charX + 0.45, cyOff + 0.15);
          }
          charX += cw + manuscript.typography.letterSpacing;
        }
      } else {
        ctx.fillText(w.text, 0, 0);
        // Subtle double-stroke for bold ink pressure (tighter offset for Arabic keeps dots/nuqat crisp)
        if (w.bold || isHeading) {
          ctx.fillText(w.text, isArabicWord ? 0.28 : 0.45, isArabicWord ? 0.1 : 0.15);
        }
      }
      ctx.shadowBlur = 0;

      // Underline / strikethrough (descender-safe vertical offset for Arabic words)
      if (w.underline) {
        const uY = isArabicWord ? Math.max(6, wSize * 0.26) : 4;
        ctx.strokeStyle = hexToRgba(ink, 0.8);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-drawW / 2, uY);
        ctx.lineTo(drawW / 2, uY + (rng() - 0.5) * 1.4);
        ctx.stroke();
      }
      if (w.strike) {
        ctx.strokeStyle = hexToRgba(ink, 0.8);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-drawW / 2 - 1, -wSize * 0.25);
        ctx.lineTo(drawW / 2 + 1, -wSize * 0.23);
        ctx.stroke();
      }

      ctx.restore();

      const advance = drawW + (w.spaceAfter ? spaceWidth + gapJitter : 0);
      cursorX += isRtl ? -advance : advance;
      lineEndX = cursorX;
    }

    // Hand-drawn heading squiggle underline following the page line's tilt/curve
    // Lower offset for RTL/Arabic so the underline clears descending letters (ي و ر ن ج م)
    if (isHeading && line.isLastLineOfBlock) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.62);
      ctx.lineWidth = line.headingLevel === 1 ? 2.2 : 1.5;
      const sx = Math.min(lineStartX, lineEndX);
      const ex = Math.max(lineStartX, lineEndX);
      const sPt = getPointOnLine(item.ruledLine, item.y, sx, isRtl);
      const ePt = getPointOnLine(item.ruledLine, item.y, ex, isRtl);
      const uOff = isRtl ? Math.max(7, fontSize * 0.34) : 5;
      drawWobblyLine(ctx, sx, sPt.y + uOff, ex, ePt.y + uOff, rng, 1.8);
      ctx.restore();
    }
  }

  // 3. Optional subtle page number in footer
  if (manuscript.paper.showPageNumber) {
    ctx.save();
    ctx.font = getFontString(face, Math.max(16, baseSize * 0.68));
    ctx.fillStyle = hexToRgba(ink, 0.58);
    ctx.textAlign = 'center';
    ctx.direction = 'ltr';
    ctx.fillText(`${page.pageIndex + 1} / ${totalPages}`, W / 2, H - Math.max(16, box.bottom * 0.45));
    ctx.restore();
  }

  ctx.restore();

  // 4. Composite offscreen ink layer onto photographed mockup with optical camera-match softness
  //    AND photo-lighting adaptation so ink sits naturally inside dim/shadowed photos.
  if (inkCanvas) {
    mainCtx.save();
    mainCtx.globalCompositeOperation = 'multiply';
    const mockupOpt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === manuscript.paper.mockupKind);
    const savedCustomMockup =
      manuscript.paper.mockupKind === 'custom' && manuscript.paper.customMockupId
        ? customMockups.find((m) => m.id === manuscript.paper.customMockupId)
        : undefined;

    if (mockupOpt?.paperBoundsMm) {
      const pb = mockupOpt.paperBoundsMm;
      const pbLeft = flipX ? pb.right : pb.left;
      const pbRight = flipX ? pb.left : pb.right;
      mainCtx.beginPath();
      mainCtx.rect(
        pbLeft * MM_TO_PX,
        pb.top * MM_TO_PX,
        CANONICAL_PAGE_WIDTH - (pbLeft + pbRight) * MM_TO_PX,
        CANONICAL_PAGE_HEIGHT - (pb.top + pb.bottom) * MM_TO_PX
      );
      mainCtx.clip();
    } else if (savedCustomMockup) {
      const isRightSide = page.direction === 'ltr' ? page.pageIndex % 2 === 0 : page.pageIndex % 2 === 1;
      const pickRight = savedCustomMockup.swapSides ? !isRightSide : isRightSide;
      const pb =
        savedCustomMockup.leftPhotoDataUrl && !pickRight
          ? savedCustomMockup.leftPaperBounds ?? savedCustomMockup.rightPaperBounds
          : savedCustomMockup.rightPaperBounds;
      if (pb) {
        const pbLeft = flipX ? pb.right : pb.left;
        const pbRight = flipX ? pb.left : pb.right;
        mainCtx.beginPath();
        mainCtx.rect(
          pbLeft * CANONICAL_PAGE_WIDTH,
          pb.top * CANONICAL_PAGE_HEIGHT,
          (1 - pbLeft - pbRight) * CANONICAL_PAGE_WIDTH,
          (1 - pb.top - pb.bottom) * CANONICAL_PAGE_HEIGHT
        );
        mainCtx.clip();
      }
    }

    // Read adaptive lighting profile for custom photos (darkness, softness, blend strength)
    const activeLighting = savedCustomMockup
      ? savedCustomMockup.leftPhotoDataUrl &&
        ((page.direction === 'ltr' ? page.pageIndex % 2 === 1 : page.pageIndex % 2 === 0) !==
          Boolean(savedCustomMockup.swapSides))
        ? savedCustomMockup.leftLighting ?? savedCustomMockup.rightLighting
        : savedCustomMockup.rightLighting
      : undefined;

    const blend = savedCustomMockup?.inkBlendStrength ?? 1.0;
    const darkness = activeLighting?.darkness ?? 0.15;
    const baseSoftness = activeLighting?.softness ?? 0.52;

    // Downscale->upscale pass keeps subtle optical match without washing out handwriting strokes
    const photoScale = Math.max(0.82, Math.min(0.96, 0.96 - darkness * 0.08 - (blend - 1) * 0.06));
    const lowCanvas = document.createElement('canvas');
    lowCanvas.width = Math.max(1, Math.round(W * scale * photoScale));
    lowCanvas.height = Math.max(1, Math.round(H * scale * photoScale));
    const lowCtx = lowCanvas.getContext('2d')!;
    lowCtx.imageSmoothingEnabled = true;
    lowCtx.imageSmoothingQuality = 'high';
    lowCtx.drawImage(inkCanvas, 0, 0, lowCanvas.width, lowCanvas.height);

    // Preserve crisp, readable ink contrast while still blending naturally into photographed paper
    const blurPx = (baseSoftness * (0.32 + darkness * 0.25) * blend * scale).toFixed(2);
    const contrastVal = Math.max(0.96, Math.min(1.12, 1.08 - darkness * 0.06)).toFixed(2);
    const brightnessLift = Math.min(1.04, 1 + darkness * 0.03).toFixed(2);
    const inkAlpha = Math.max(0.88, Math.min(0.99, 0.98 - darkness * 0.06 * blend));

    mainCtx.imageSmoothingEnabled = true;
    mainCtx.imageSmoothingQuality = 'high';
    const canFilter = 'filter' in mainCtx;
    if (canFilter) {
      mainCtx.filter = `blur(${blurPx}px) contrast(${contrastVal}) brightness(${brightnessLift})`;
    }
    mainCtx.globalAlpha = inkAlpha;
    const rawQuad = savedCustomMockup
      ? savedCustomMockup.leftPhotoDataUrl &&
        ((page.direction === 'ltr' ? page.pageIndex % 2 === 1 : page.pageIndex % 2 === 0) !==
          Boolean(savedCustomMockup.swapSides))
        ? savedCustomMockup.leftQuad ?? savedCustomMockup.rightQuad
        : savedCustomMockup.rightQuad
      : undefined;
    const activeQuad = rawQuad
      ? flipX
        ? mirrorQuadHorizontally(rawQuad)
        : rawQuad
      : null;

    if (activeQuad && !isIdentityQuad(activeQuad)) {
      drawWarpedImageToQuad(mainCtx, lowCanvas, activeQuad, W, H, 14);
    } else {
      mainCtx.drawImage(lowCanvas, 0, 0, W, H);
    }
    if (canFilter) {
      mainCtx.filter = 'none';
    }
    mainCtx.restore();
  }

  // 5. Composite human fingers/thumb physically ABOVE the handwriting ink (real occlusion!)
  if (handOverlayImg) {
    mainCtx.save();
    if (flipX) {
      mainCtx.translate(W, 0);
      mainCtx.scale(-1, 1);
    }
    mainCtx.drawImage(handOverlayImg, 0, 0, W, H);
    mainCtx.restore();
  }

  // 6. Optional page grain / shading / camera softness (unifies photo + ink texture together)
  applyPostPaperEffects(mainCtx, r);
}
