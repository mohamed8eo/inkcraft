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

interface TextItemLike {
  str: string;
  transform: number[];
  hasEOL?: boolean;
}

interface ParsedLine {
  y: number;
  text: string;
  size: number;
}

/**
 * Extract structured text from a PDF entirely in the browser and merge
 * soft-wrapped lines into natural Markdown paragraphs, headings, and lists.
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

  const pageLines: ParsedLine[][] = [];
  const fontSizes: number[] = [];
  const lineGaps: number[] = [];
  let totalChars = 0;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows: Map<number, Array<{ x: number; text: string; size: number }>> = new Map();

    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const item = raw as TextItemLike;
      const text = item.str;
      if (!text.trim()) continue;
      totalChars += text.trim().length;
      const size = Math.abs(item.transform?.[0] || item.transform?.[3] || 12);
      fontSizes.push(size);
      const yBucket = Math.round((item.transform?.[5] ?? 0) / 4) * 4;
      const x = item.transform?.[4] ?? 0;
      const list = rows.get(yBucket) ?? [];
      list.push({ x, text, size });
      rows.set(yBucket, list);
    }

    // Sort top-to-bottom (PDF y decreases downward)
    const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
    const lines: ParsedLine[] = [];
    for (let i = 0; i < sortedY.length; i++) {
      const y = sortedY[i];
      const segments = rows.get(y)!.sort((a, b) => a.x - b.x);
      const joined = segments.map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
      const maxSize = Math.max(...segments.map((s) => s.size));
      if (joined) {
        if (lines.length > 0) {
          const gap = lines[lines.length - 1].y - y;
          if (gap > 2 && gap < 48) lineGaps.push(gap);
        }
        lines.push({ y, text: joined, size: maxSize });
      }
    }
    pageLines.push(lines);
  }

  if (totalChars < 20) {
    return { markdown: '', pageCount, isScannedLikely: true };
  }

  fontSizes.sort((a, b) => a - b);
  const medianSize = fontSizes[Math.floor(fontSizes.length / 2)] || 12;

  lineGaps.sort((a, b) => a - b);
  const medianGap = lineGaps[Math.floor(lineGaps.length / 2)] || medianSize * 1.4;

  const isBullet = (s: string) => /^[•▪◦‣\-*]\s+/.test(s);
  const isNumbered = (s: string) => /^\d+[.)]\s+/.test(s);
  const isHeadingSize = (sz: number, txt: string) => sz >= medianSize * 1.18 && txt.length < 110;

  const mdPages: string[] = pageLines.map((lines) => {
    const blocks: string[] = [];
    let currentPara: string[] = [];

    const flushPara = () => {
      if (currentPara.length > 0) {
        // Join soft-wrapped lines cleanly (rejoin hyphenated breaks too)
        const merged = currentPara.reduce((acc, part) => {
          if (!acc) return part;
          if (acc.endsWith('-') && /^[a-z]/.test(part)) return acc.slice(0, -1) + part;
          return `${acc} ${part}`;
        }, '');
        blocks.push(merged);
        currentPara = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const prev = i > 0 ? lines[i - 1] : null;
      const gap = prev ? prev.y - line.y : 0;

      if (isHeadingSize(line.size, line.text)) {
        flushPara();
        const level = line.size >= medianSize * 1.38 ? '#' : '##';
        blocks.push(`${level} ${line.text}`);
        continue;
      }

      if (isBullet(line.text)) {
        flushPara();
        blocks.push(`- ${line.text.replace(/^[•▪◦‣\-*]\s+/, '')}`);
        continue;
      }

      if (isNumbered(line.text)) {
        flushPara();
        blocks.push(line.text);
        continue;
      }

      // Break paragraph on noticeable vertical gap or after a short sentence-ending line
      const bigGap = prev && gap > medianGap * 1.42;
      const prevEndedSentence =
        prev && /[.!?:]$/.test(prev.text) && prev.text.length < 62;
      if (currentPara.length > 0 && (bigGap || prevEndedSentence)) {
        flushPara();
      }
      currentPara.push(line.text);
    }
    flushPara();

    return blocks.join('\n\n');
  });

  return {
    markdown: mdPages.filter(Boolean).join('\n\n'),
    pageCount,
    isScannedLikely: false,
  };
}
