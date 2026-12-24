import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, MM_TO_PX, MOCKUP_PAPER_OPTIONS } from '../data/catalog';
import type { HandwritingFace, Manuscript } from '../types/studio';
import { parseMarkdownToBlocks, spansToPlainText, type DocBlock, type StyledSpan } from './markdownParser';
import {
  applyPostPaperEffects,
  drawPaperBackground,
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
  isFirstLineOfBlock?: boolean;
  isLastLineOfBlock?: boolean;
}

export interface PageLayoutItem {
  type: 'line';
  line: RenderedLine;
  y: number; // absolute y on canonical page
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
}

export interface PageCodeBoxItem {
  type: 'code-box';
  y: number;
  left: number;
  width: number;
  height: number;
  lines: string[];
  lineHeight: number;
}

export type PageDrawable = PageLayoutItem | PageHrItem | PageTableItem | PageCodeBoxItem;

export interface PaginatedPage {
  pageIndex: number;
  direction: 'ltr' | 'rtl';
  items: PageDrawable[];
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
  wordSpacing: number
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
      ctx.font = getFontString(face, span.code ? fontSize * 0.78 : fontSize, span.bold, span.italic, span.code);
      const measured = ctx.measureText(seg).width + Math.max(0, seg.length - 1) * letterSpacing;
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

function wrapTokens(
  tokens: WordToken[],
  maxWidth: number,
  spaceWidth: number
): WordToken[][] {
  const lines: WordToken[][] = [];
  let current: WordToken[] = [];
  let x = 0;

  for (const tok of tokens) {
    if (tok.text === '\n') {
      lines.push(current);
      current = [];
      x = 0;
      continue;
    }
    const nextW = tok.width + (current.length > 0 ? spaceWidth : 0);
    if (current.length > 0 && x + nextW > maxWidth) {
      lines.push(current);
      current = [tok];
      x = tok.width;
    } else {
      current.push(tok);
      x += nextW;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

/**
 * Paginate the active Manuscript's Markdown AST into crisp canonical pages.
 */
export function paginateManuscript(
  manuscript: Manuscript,
  face: HandwritingFace,
  measureCtx: CanvasRenderingContext2D
): PaginatedPage[] {
  const blocks: DocBlock[] = parseMarkdownToBlocks(manuscript.content);
  const globalDir =
    manuscript.direction === 'auto'
      ? detectTextDirection(manuscript.content)
      : manuscript.direction;

  const baseSize = manuscript.typography.fontSize;
  const baseLineH = Math.max(24, baseSize * manuscript.typography.lineHeight);
  const paraGap = Math.max(0, manuscript.typography.paragraphSpacing);

  const pages: PaginatedPage[] = [];
  let pageIndex = 0;
  let currentItems: PageDrawable[] = [];
  let box = getMarginBoxPx(manuscript.margins, pageIndex, manuscript.paper);
  // Start cleanly inside top paper margin so heading ascenders are never clipped
  let y = box.top + baseLineH * 1.15;

  const flushPage = () => {
    pages.push({ pageIndex, direction: globalDir, items: currentItems });
    pageIndex++;
    currentItems = [];
    box = getMarginBoxPx(manuscript.margins, pageIndex, manuscript.paper);
    y = box.top + baseLineH * 1.15;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > CANONICAL_PAGE_HEIGHT - box.bottom && currentItems.length > 0) {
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
      ensureSpace(baseLineH * 0.8);
      currentItems.push({ type: 'hr', y: y - baseLineH * 0.2, left: box.left, width: box.width });
      y += baseLineH * 0.85 + paraGap * 0.5;
      continue;
    }

    if (block.kind === 'code') {
      const codeSize = Math.max(13, baseSize * 0.62);
      const codeLineH = codeSize * 1.5;
      const rawLines = block.text.split('\n');
      const boxH = rawLines.length * codeLineH + 24;
      ensureSpace(boxH);
      currentItems.push({
        type: 'code-box',
        y: y - baseLineH * 0.55,
        left: box.left,
        width: box.width,
        height: boxH,
        lines: rawLines,
        lineHeight: codeLineH,
      });
      y += boxH + paraGap;
      continue;
    }

    if (block.kind === 'table') {
      const rowH = Math.max(30, baseLineH * 0.92);
      const totalH = (block.rows.length + 1) * rowH + 12;
      ensureSpace(totalH);
      currentItems.push({
        type: 'table',
        y: y - baseLineH * 0.55,
        left: box.left,
        width: box.width,
        headers: block.headers,
        rows: block.rows,
        rowHeight: rowH,
        direction: globalDir,
      });
      y += totalH + paraGap * 1.1;
      continue;
    }

    // Text-based blocks
    const isHeading = block.kind === 'heading';
    const isQuote = block.kind === 'blockquote';
    const isList = block.kind === 'list-item';

    const scaleFactor =
      isHeading
        ? block.level === 1
          ? 1.32
          : block.level === 2
            ? 1.16
            : 1.06
        : 1;
    const size = baseSize * scaleFactor;
    const lineH = isHeading ? baseLineH * (block.level === 1 ? 1.25 : 1.12) : baseLineH;
    const blockDir = containsArabic(spansToPlainText(block.spans)) ? 'rtl' : globalDir;

    const indent = isQuote ? 26 : isList ? 28 : 0;
    // Reserve breathing room for per-word spacing/scale jitter so words never clip at the right margin
    const r = manuscript.realism;
    const jitterReserve = 12 + r.scaleJitter * 14 + (r.corrections ? 28 : 0);
    const maxW = Math.max(120, box.width - indent - jitterReserve);

    measureCtx.font = getFontString(face, size, isHeading);
    const spaceW = Math.max(5, measureCtx.measureText(' ').width + manuscript.typography.wordSpacing);
    const worstCaseSpaceW = spaceW + r.spacingJitter * 2.2;
    const tokens = tokenizeSpans(
      block.spans,
      measureCtx,
      face,
      size,
      manuscript.typography.letterSpacing,
      manuscript.typography.wordSpacing
    );
    const wrapped = wrapTokens(tokens, maxW, worstCaseSpaceW);

    if (isHeading && currentItems.length > 0) {
      y += paraGap * 0.6;
    }

    wrapped.forEach((lineWords, li) => {
      // Reserve full descender + baseline jitter clearance so bottom lines never cross the paper edge
      ensureSpace(size * 0.55 + r.baselineJitter * 6);
      currentItems.push({
        type: 'line',
        y,
        line: {
          yOffset: y,
          lineHeight: lineH,
          kind: block.kind,
          headingLevel: isHeading ? block.level : undefined,
          direction: blockDir,
          words: lineWords,
          bulletPrefix:
            isList && li === 0
              ? block.checked !== undefined
                ? undefined
                : block.ordered
                  ? `${block.index}.`
                  : '•'
              : undefined,
          checked: isList && li === 0 ? block.checked : undefined,
          isFirstLineOfBlock: li === 0,
          isLastLineOfBlock: li === wrapped.length - 1,
        },
      });
      y += lineH;
    });

    y += isList ? paraGap * 0.35 : paraGap;
  }

  if (currentItems.length > 0 || pages.length === 0) {
    pages.push({ pageIndex, direction: globalDir, items: currentItems });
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
  amplitude: number
): void {
  const segs = Math.max(3, Math.round(Math.abs(x2 - x1) / 28));
  ctx.beginPath();
  ctx.moveTo(x1, y1 + (rng() - 0.5) * amplitude);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + (rng() - 0.5) * amplitude;
    ctx.lineTo(x, y);
  }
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

  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const box = getMarginBoxPx(manuscript.margins, page.pageIndex, manuscript.paper);
  const baseSize = manuscript.typography.fontSize;
  const baseLineH = Math.max(24, baseSize * manuscript.typography.lineHeight);
  const mockupUrl = getMockupImageUrl(manuscript.paper);
  const handOverlayUrl = getMockupHandOverlayUrl(manuscript.paper);
  const flipX = shouldFlipMockupHorizontally(manuscript.paper, page.pageIndex);
  const [mockupImg, handOverlayImg] = await Promise.all([
    mockupUrl ? loadImageCached(mockupUrl) : Promise.resolve(null),
    handOverlayUrl ? loadImageCached(handOverlayUrl) : Promise.resolve(null),
  ]);

  // 1. Paper background (alternates Right → Left → Right → Left like a real open notebook!)
  drawPaperBackground(ctx, manuscript.paper, baseLineH, box.top + baseLineH * 0.85, page.direction, mockupImg, flipX);

  // Use multiply blending on photographed notebook mockups so ink absorbs naturally into paper grain & lighting
  const useMultiplyInk = manuscript.paper.category === 'mockup';

  // Deterministic RNG unique to this manuscript seed + page index
  const rng = createSeededRng((manuscript.seed ^ hashString(`page_${page.pageIndex}`)) >>> 0);
  const r = manuscript.realism;
  const ink = manuscript.typography.inkColor;

  ctx.textBaseline = 'alphabetic';
  ctx.save();
  if (useMultiplyInk) {
    ctx.globalCompositeOperation = 'multiply';
    // Clip ink strictly to the measured physical paper rectangle so writing never spills onto the desk/fabric
    const mockupOpt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === manuscript.paper.mockupKind);
    if (mockupOpt?.paperBoundsMm) {
      const pb = mockupOpt.paperBoundsMm;
      const pbLeft = flipX ? pb.right : pb.left;
      const pbRight = flipX ? pb.left : pb.right;
      ctx.beginPath();
      ctx.rect(
        pbLeft * MM_TO_PX,
        pb.top * MM_TO_PX,
        CANONICAL_PAGE_WIDTH - (pbLeft + pbRight) * MM_TO_PX,
        CANONICAL_PAGE_HEIGHT - (pb.top + pb.bottom) * MM_TO_PX
      );
      ctx.clip();
    }
  }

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

    if (item.type === 'code-box') {
      ctx.save();
      ctx.fillStyle = hexToRgba('#2b3340', 0.06);
      ctx.strokeStyle = hexToRgba(ink, 0.35);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(item.left, item.y, item.width, item.height, 8);
      ctx.fill();
      ctx.stroke();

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
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 1.4;

      // Outer border + horizontal lines (slightly imperfect hand-drawn)
      for (let ri = 0; ri <= item.rows.length + 1; ri++) {
        const ly = item.y + ri * item.rowHeight;
        drawWobblyLine(ctx, item.left, ly, item.left + item.width, ly, rng, 1.4);
      }
      for (let ci = 0; ci <= cols; ci++) {
        const lx = item.left + ci * colW;
        ctx.beginPath();
        ctx.moveTo(lx + (rng() - 0.5) * 1.4, item.y);
        ctx.lineTo(lx + (rng() - 0.5) * 1.4, item.y + totalH);
        ctx.stroke();
      }

      // Draw cell contents
      const cellSize = Math.max(14, baseSize * 0.8);
      const drawRow = (cells: StyledSpan[][], ri: number, isHeader: boolean) => {
        if (isHeader) {
          ctx.fillStyle = hexToRgba('#ecd66d', 0.28);
          ctx.fillRect(item.left + 1, item.y + 1, item.width - 2, item.rowHeight - 2);
        }
        cells.forEach((spans, ci) => {
          const text = spansToPlainText(spans);
          const colIdx = item.direction === 'rtl' ? cols - 1 - ci : ci;
          const cx = item.left + colIdx * colW + (item.direction === 'rtl' ? colW - 10 : 10);
          const cy = item.y + ri * item.rowHeight + item.rowHeight * 0.68;
          ctx.font = getFontString(face, cellSize, isHeader);
          ctx.fillStyle = hexToRgba(ink, isHeader ? 0.96 : 0.88);
          ctx.direction = item.direction;
          ctx.textAlign = item.direction === 'rtl' ? 'right' : 'left';
          ctx.fillText(text, cx, cy, colW - 18);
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
    const indent = line.kind === 'blockquote' ? 26 : line.kind === 'list-item' ? 28 : 0;
    const isHeading = line.kind === 'heading';
    const scaleFactor =
      isHeading
        ? line.headingLevel === 1
          ? 1.32
          : line.headingLevel === 2
            ? 1.16
            : 1.06
        : 1;
    const fontSize = baseSize * scaleFactor;

    // Line-level gentle baseline drift
    const lineDrift = (rng() - 0.5) * r.baselineJitter * 2.4;

    // Blockquote hand-drawn vertical bar
    if (line.kind === 'blockquote') {
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.55);
      ctx.lineWidth = 3;
      const bx = isRtl ? CANONICAL_PAGE_WIDTH - box.right - 8 : box.left + 8;
      ctx.beginPath();
      ctx.moveTo(bx + (rng() - 0.5) * 1.2, item.y - fontSize * 0.85);
      ctx.lineTo(bx + (rng() - 0.5) * 1.2, item.y + fontSize * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    // List bullet or hand-drawn checkbox
    if (line.kind === 'list-item' && line.isFirstLineOfBlock) {
      ctx.save();
      const bx = isRtl ? CANONICAL_PAGE_WIDTH - box.right - 16 : box.left + 6;
      if (line.checked !== undefined) {
        // Hand-drawn checkbox
        const sz = Math.min(18, fontSize * 0.56);
        const topY = item.y - sz * 0.85;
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
        ctx.fillText(line.bulletPrefix, bx + (isRtl ? 10 : 0), item.y + lineDrift);
      }
      ctx.restore();
    }

    // Draw words with deterministic realism micro-jitter
    ctx.font = getFontString(face, fontSize, isHeading);
    const spaceWidth = Math.max(5, ctx.measureText(' ').width + manuscript.typography.wordSpacing);

    let cursorX = isRtl
      ? CANONICAL_PAGE_WIDTH - box.right - indent
      : box.left + indent;

    const lineStartX = cursorX;
    let lineEndX = cursorX;

    for (let wi = 0; wi < line.words.length; wi++) {
      const w = line.words[wi];
      const wSize = (w.code ? fontSize * 0.78 : fontSize) * (1 + (rng() - 0.5) * r.scaleJitter * 0.09);
      const yJitter = lineDrift + (rng() - 0.5) * r.baselineJitter * 4.4;
      const angle = (rng() - 0.5) * r.slantJitter * 0.036;
      const gapJitter = (rng() - 0.5) * r.spacingJitter * 5.2;
      const alpha = Math.max(0.62, Math.min(1, 0.92 - rng() * r.opacityJitter * 0.24));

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
        ctx.font = getFontString(face, wSize, w.bold, w.italic);
        const tw = ctx.measureText(typo).width;
        const tx = isRtl ? cursorX - tw / 2 : cursorX + tw / 2;
        ctx.translate(tx, item.y + yJitter);
        ctx.rotate(angle);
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

      // Draw actual word
      ctx.save();
      ctx.font = getFontString(face, wSize, isHeading || w.bold, w.italic, w.code);
      const drawW = w.width;
      const centerX = isRtl ? cursorX - drawW / 2 : cursorX + drawW / 2;

      // Marker highlight (==text==)
      if (w.highlight) {
        ctx.fillStyle = 'rgba(236, 214, 109, 0.52)';
        const hx = isRtl ? cursorX - drawW - 3 : cursorX - 3;
        ctx.fillRect(hx, item.y - wSize * 0.78 + yJitter, drawW + 6, wSize * 0.98);
      }

      // Inline code pill
      if (w.code) {
        ctx.fillStyle = hexToRgba('#2b3340', 0.08);
        const cx = isRtl ? cursorX - drawW - 2 : cursorX - 2;
        ctx.fillRect(cx, item.y - wSize * 0.8 + yJitter, drawW + 4, wSize * 1.05);
      }

      ctx.translate(centerX, item.y + yJitter);
      ctx.rotate(angle);
      ctx.fillStyle = hexToRgba(ink, w.bold || isHeading ? Math.min(1, alpha + 0.06) : alpha);
      ctx.direction = line.direction;
      ctx.textAlign = 'center';

      // Subtle ballpoint ink bleed micro-halo when paper grain is active
      if (r.paperGrain && !w.code) {
        ctx.shadowColor = hexToRgba(ink, 0.22);
        ctx.shadowBlur = 0.55;
      }

      // Per-character baseline micro-jitter for Latin words (keeps Arabic HarfBuzz cursive joining 100% intact!)
      const isLatinWord = !containsArabic(w.text) && !w.code && w.text.length >= 2 && r.baselineJitter > 0.12;
      if (isLatinWord) {
        ctx.textAlign = 'left';
        let charX = -drawW / 2;
        for (let ci = 0; ci < w.text.length; ci++) {
          const ch = w.text[ci];
          const cw = ctx.measureText(ch).width;
          const cyOff = (rng() - 0.5) * r.baselineJitter * 2.1;
          ctx.fillText(ch, charX, cyOff);
          if (w.bold || isHeading) {
            ctx.fillText(ch, charX + 0.45, cyOff + 0.15);
          }
          charX += cw + manuscript.typography.letterSpacing;
        }
      } else {
        ctx.fillText(w.text, 0, 0);
        // Subtle double-stroke for bold ink pressure
        if (w.bold || isHeading) {
          ctx.fillText(w.text, 0.45, 0.15);
        }
      }
      ctx.shadowBlur = 0;

      // Underline / strikethrough
      if (w.underline) {
        ctx.strokeStyle = hexToRgba(ink, 0.8);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-drawW / 2, 4);
        ctx.lineTo(drawW / 2, 4 + (rng() - 0.5) * 1.4);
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

    // Hand-drawn heading squiggle underline
    if (isHeading && line.isLastLineOfBlock) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(ink, 0.62);
      ctx.lineWidth = line.headingLevel === 1 ? 2.2 : 1.5;
      const sx = Math.min(lineStartX, lineEndX);
      const ex = Math.max(lineStartX, lineEndX);
      drawWobblyLine(ctx, sx, item.y + 7, ex, item.y + 7, rng, 2.2);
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

  // 4. Composite human fingers/thumb physically ABOVE the handwriting ink (real occlusion!)
  if (handOverlayImg) {
    ctx.save();
    if (flipX) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(handOverlayImg, 0, 0, W, H);
    ctx.restore();
  }

  // 5. Optional page grain / shading / camera softness
  applyPostPaperEffects(ctx, r);
}
