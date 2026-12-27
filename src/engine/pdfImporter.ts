import * as pdfjsLib from 'pdfjs-dist';
// Bundle worker via Vite URL import so PDF extraction works offline/locally
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { MAX_PDF_PAGES, validatePdfFile } from '../lib/security';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfExtractResult {
  markdown: string;
  pageCount: number;
  isScannedLikely: boolean;
}

export interface RawPdfItem {
  text: string;
  x: number;
  y: number;
  width: number;
  size: number;
  isBold?: boolean;
}

interface TextItemLike {
  str: string;
  transform: number[];
  width?: number;
  fontName?: string;
  hasEOL?: boolean;
}

interface CellSpan {
  xStart: number;
  xEnd: number;
  text: string;
  size: number;
  isBold: boolean;
}

interface ParsedRow {
  y: number;
  xStart: number;
  xEnd: number;
  text: string;
  size: number;
  isBold: boolean;
  cells: CellSpan[];
}

const BULLET_RE = /^(?:[•▪◦‣●○■□▸►–—\-*])\s+/;
const NUMBERED_RE = /^\d+[.)]\s+/;
const BOLD_FONT_RE = /(?:bold|demi|semibold|black|heavy|medi|bd$)/i;

function escapePipe(s: string): string {
  return s.replace(/\|/g, '\\|').trim();
}

function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] || fallback;
}

function clusterRows(items: RawPdfItem[]): ParsedRow[] {
  const clean = items
    .filter((it) => it.text.trim().length > 0)
    .sort((a, b) => {
      const yDiff = b.y - a.y;
      return Math.abs(yDiff) > 2 ? yDiff : a.x - b.x;
    });

  if (clean.length === 0) return [];

  const medianSize = median(clean.map((i) => i.size), 12);
  const yTolerance = Math.max(2.6, medianSize * 0.36);
  const cellGapThreshold = Math.max(12, medianSize * 1.15);

  // Cluster items into visual rows by baseline Y proximity
  const rawGroups: Array<{ ySum: number; count: number; items: RawPdfItem[] }> = [];
  for (const item of clean) {
    let target: (typeof rawGroups)[number] | undefined;
    for (let i = rawGroups.length - 1; i >= 0; i--) {
      const g = rawGroups[i];
      const avgY = g.ySum / g.count;
      if (Math.abs(item.y - avgY) <= yTolerance) {
        target = g;
        break;
      }
      if (avgY - item.y > yTolerance * 2.5) break;
    }
    if (target) {
      target.items.push(item);
      target.ySum += item.y;
      target.count += 1;
    } else {
      rawGroups.push({ ySum: item.y, count: 1, items: [item] });
    }
  }

  rawGroups.sort((a, b) => b.ySum / b.count - a.ySum / a.count);

  const rows: ParsedRow[] = [];
  for (const g of rawGroups) {
    const sorted = g.items.sort((a, b) => a.x - b.x);
    const cells: CellSpan[] = [];

    for (const seg of sorted) {
      const trimmed = seg.text.replace(/\s+/g, ' ').trim();
      if (!trimmed) continue;
      const segEnd = seg.x + Math.max(0, seg.width);
      const prev = cells[cells.length - 1];

      if (!prev) {
        cells.push({
          xStart: seg.x,
          xEnd: segEnd,
          text: trimmed,
          size: seg.size,
          isBold: Boolean(seg.isBold),
        });
        continue;
      }

      const gap = seg.x - prev.xEnd;
      if (gap >= cellGapThreshold) {
        cells.push({
          xStart: seg.x,
          xEnd: segEnd,
          text: trimmed,
          size: seg.size,
          isBold: Boolean(seg.isBold),
        });
      } else {
        const needsSpace =
          gap > seg.size * 0.12 &&
          !prev.text.endsWith('-') &&
          !/^[,.;:!?)]/.test(trimmed) &&
          !prev.text.endsWith('(');
        prev.text = needsSpace ? `${prev.text} ${trimmed}` : `${prev.text}${trimmed}`;
        prev.xEnd = Math.max(prev.xEnd, segEnd);
        prev.size = Math.max(prev.size, seg.size);
        prev.isBold = prev.isBold || Boolean(seg.isBold);
      }
    }

    if (cells.length === 0) continue;

    const fullText = cells
      .map((c) => c.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const maxSize = Math.max(...cells.map((c) => c.size));
    const allBold = cells.every((c) => c.isBold);

    rows.push({
      y: g.ySum / g.count,
      xStart: cells[0].xStart,
      xEnd: cells[cells.length - 1].xEnd,
      text: fullText,
      size: maxSize,
      isBold: allBold,
      cells,
    });
  }

  return rows;
}

/**
 * Determine shared column anchors for a candidate run of multi-cell rows
 * and format them as a Markdown table.
 */
function buildMarkdownTable(tableRows: ParsedRow[], medianSize: number): string | null {
  if (tableRows.length < 2) return null;

  const colTolerance = Math.max(18, medianSize * 2.2);
  const colAnchors: number[] = [];

  for (const row of tableRows) {
    for (const cell of row.cells) {
      const idx = colAnchors.findIndex((a) => Math.abs(a - cell.xStart) <= colTolerance);
      if (idx === -1) {
        colAnchors.push(cell.xStart);
      } else {
        colAnchors[idx] = (colAnchors[idx] + cell.xStart) / 2;
      }
    }
  }
  colAnchors.sort((a, b) => a - b);

  // Merge overly close anchors
  const mergedCols: number[] = [];
  for (const a of colAnchors) {
    const prev = mergedCols[mergedCols.length - 1];
    if (prev !== undefined && a - prev < colTolerance * 0.75) {
      mergedCols[mergedCols.length - 1] = (prev + a) / 2;
    } else {
      mergedCols.push(a);
    }
  }

  if (mergedCols.length < 2) return null;

  // Require that at least half the rows genuinely populate 2+ columns
  const multiCellCount = tableRows.filter((r) => r.cells.length >= 2).length;
  if (multiCellCount < 2) return null;

  const mappedRows: string[][] = tableRows.map((row) => {
    const buckets: string[] = Array.from({ length: mergedCols.length }, () => '');
    for (const cell of row.cells) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < mergedCols.length; c++) {
        const d = Math.abs(cell.xStart - mergedCols[c]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      const val = escapePipe(cell.text);
      buckets[bestIdx] = buckets[bestIdx] ? `${buckets[bestIdx]} ${val}` : val;
    }
    return buckets;
  });

  // Drop empty columns that never receive content
  const usedCols = mergedCols
    .map((_, ci) => ci)
    .filter((ci) => mappedRows.some((r) => r[ci].length > 0));
  if (usedCols.length < 2) return null;

  const header = `| ${usedCols.map((ci) => mappedRows[0][ci]).join(' | ')} |`;
  const sep = `| ${usedCols.map(() => '---').join(' | ')} |`;
  const body = mappedRows
    .slice(1)
    .map((r) => `| ${usedCols.map((ci) => r[ci]).join(' | ')} |`);

  return [header, sep, ...body].join('\n');
}

function isHeadingRow(row: ParsedRow, medianSize: number, gapBefore: number, medianGap: number): boolean {
  const len = row.text.length;
  if (len === 0 || len > 130) return false;
  if (BULLET_RE.test(row.text) || NUMBERED_RE.test(row.text)) return false;
  if (row.cells.length >= 2) return false;

  if (row.size >= medianSize * 1.15) return true;
  if (
    row.isBold &&
    len <= 90 &&
    !/[.!?]$/.test(row.text) &&
    (gapBefore === 0 || gapBefore >= medianGap * 1.1)
  ) {
    return true;
  }
  return false;
}

/**
 * Pure reconstruction helper: converts extracted PDF items per page into structured
 * Markdown preserving headings, paragraphs, bullet/numbered lists, and tables.
 */
export function reconstructMarkdownFromPages(pagesItems: RawPdfItem[][]): string {
  const pageRows = pagesItems.map((items) => clusterRows(items));
  const allSizes: number[] = [];
  const allGaps: number[] = [];
  const allLefts: number[] = [];
  const allWidths: number[] = [];

  for (const rows of pageRows) {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      allSizes.push(r.size);
      allLefts.push(r.xStart);
      if (r.xEnd > r.xStart) allWidths.push(r.xEnd - r.xStart);
      if (i > 0) {
        const gap = rows[i - 1].y - r.y;
        if (gap > 2 && gap < 60) allGaps.push(gap);
      }
    }
  }

  const medianSize = median(allSizes, 12);
  const medianGap = median(allGaps, medianSize * 1.38);
  // Base left margin (lower quartile avoids indented lists/paragraphs skewing it)
  const sortedLefts = [...allLefts].sort((a, b) => a - b);
  const baseLeftX = sortedLefts[Math.floor(sortedLefts.length * 0.15)] ?? 0;
  // Estimate typical full line width from upper-end rows
  const sortedWidths = [...allWidths].sort((a, b) => a - b);
  const fullLineWidth = sortedWidths[Math.floor(sortedWidths.length * 0.85)] ?? 360;

  const mdPages: string[] = pageRows.map((rows) => {
    const blocks: string[] = [];
    let currentPara: string[] = [];
    let lastParaRow: ParsedRow | null = null;

    const flushPara = () => {
      if (currentPara.length === 0) return;
      const merged = currentPara.reduce((acc, part) => {
        if (!acc) return part;
        if (acc.endsWith('-') && /^[a-z]/.test(part)) return acc.slice(0, -1) + part;
        return `${acc} ${part}`;
      }, '');
      blocks.push(merged);
      currentPara = [];
      lastParaRow = null;
    };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const prev = i > 0 ? rows[i - 1] : null;
      const gap = prev ? prev.y - row.y : 0;

      // 1. Detect contiguous multi-column table runs
      if (row.cells.length >= 2) {
        let j = i;
        while (j < rows.length) {
          const cand = rows[j];
          if (cand.cells.length >= 2) {
            j++;
            continue;
          }
          // Allow at most a single wrapped/sparse continuation row if followed immediately by another multi-cell row
          const next = rows[j + 1];
          const gapOk = j > i && rows[j - 1].y - cand.y <= medianGap * 2.1;
          if (next && next.cells.length >= 2 && gapOk && !isHeadingRow(cand, medianSize, medianGap, medianGap)) {
            j++;
            continue;
          }
          break;
        }
        const candidateRows = rows.slice(i, j);
        const tableMd = buildMarkdownTable(candidateRows, medianSize);
        if (tableMd) {
          flushPara();
          blocks.push(tableMd);
          i = j - 1;
          continue;
        }
      }

      // 2. Headings (font size or bold standalone line)
      if (isHeadingRow(row, medianSize, gap, medianGap)) {
        flushPara();
        const level = row.size >= medianSize * 1.38 ? '#' : row.size >= medianSize * 1.15 ? '##' : '###';
        blocks.push(`${level} ${row.text}`);
        continue;
      }

      // 3. Bullet list items (preserve indentation level)
      if (BULLET_RE.test(row.text)) {
        flushPara();
        const indentUnits = Math.max(0, Math.round((row.xStart - baseLeftX) / Math.max(12, medianSize * 1.4)));
        const pad = indentUnits > 0 ? '  '.repeat(Math.min(3, indentUnits)) : '';
        blocks.push(`${pad}- ${row.text.replace(BULLET_RE, '')}`);
        continue;
      }

      // 4. Numbered list items
      if (NUMBERED_RE.test(row.text)) {
        flushPara();
        const indentUnits = Math.max(0, Math.round((row.xStart - baseLeftX) / Math.max(12, medianSize * 1.4)));
        const pad = indentUnits > 0 ? '  '.repeat(Math.min(3, indentUnits)) : '';
        blocks.push(`${pad}${row.text}`);
        continue;
      }

      // 5. Normal prose paragraph merging & breaks
      const bigGap = Boolean(prev && gap > medianGap * 1.32);
      const prevRowWidth = lastParaRow ? lastParaRow.xEnd - lastParaRow.xStart : fullLineWidth;
      const prevShortSentenceEnd =
        lastParaRow !== null &&
        /[.!?:؟]$/.test(lastParaRow.text) &&
        prevRowWidth < fullLineWidth * 0.78;
      const indentShift =
        lastParaRow !== null &&
        row.xStart - baseLeftX > medianSize * 1.1 &&
        lastParaRow.xStart - baseLeftX < medianSize * 0.5;

      if (currentPara.length > 0 && (bigGap || prevShortSentenceEnd || indentShift)) {
        flushPara();
      }
      currentPara.push(row.text);
      lastParaRow = row;
    }

    flushPara();
    return blocks.join('\n\n');
  });

  return mdPages.filter(Boolean).join('\n\n');
}

/**
 * Extract structured text from a PDF entirely in the browser and reconstruct
 * Markdown headings, paragraphs, lists, and tables.
 */
export async function extractPdfToMarkdown(file: File): Promise<PdfExtractResult> {
  const fileError = validatePdfFile(file);
  if (fileError) {
    throw new Error(fileError);
  }
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pageCount = pdf.numPages;
  if (pageCount > MAX_PDF_PAGES) {
    throw new Error('too_many_pages');
  }

  const pagesItems: RawPdfItem[][] = [];
  let totalChars = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const styles = (content.styles ?? {}) as Record<string, { fontFamily?: string }>;
    const items: RawPdfItem[] = [];

    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const item = raw as TextItemLike;
      const text = item.str;
      if (!text.trim()) continue;
      totalChars += text.trim().length;

      const t0 = item.transform?.[0] ?? 0;
      const t1 = item.transform?.[1] ?? 0;
      const t3 = item.transform?.[3] ?? 12;
      const size = Math.max(6, Math.hypot(t0, t1) || Math.abs(t3) || 12);
      const x = item.transform?.[4] ?? 0;
      const y = item.transform?.[5] ?? 0;
      const width =
        typeof item.width === 'number' && item.width > 0
          ? item.width
          : text.length * size * 0.52;

      const fontKey = item.fontName ?? '';
      const fontFamily = styles[fontKey]?.fontFamily ?? '';
      const isBold = BOLD_FONT_RE.test(fontKey) || BOLD_FONT_RE.test(fontFamily);

      items.push({ text, x, y, width, size, isBold });
    }

    pagesItems.push(items);
  }

  if (totalChars < 20) {
    return { markdown: '', pageCount, isScannedLikely: true };
  }

  return {
    markdown: reconstructMarkdownFromPages(pagesItems),
    pageCount,
    isScannedLikely: false,
  };
}
