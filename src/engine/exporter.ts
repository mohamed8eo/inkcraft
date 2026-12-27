import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { useStudioStore } from '../store/useStudioStore';
import type { HandwritingFace, Manuscript, PaperLineGrid } from '../types/studio';
import { paginateManuscript, renderPageToCanvas } from './handwritingEngine';
import { buildSpreadPairs, renderSpreadToCanvas } from './spreadCompositor';
import {
  applyLineGridAdjustments,
  detectRuledLinesFromImage,
  type CustomMockupPageGrids,
} from './lineDetector';
import { loadImageCached } from './paperRenderer';

async function resolveCustomLineGrid(
  manuscript: Manuscript
): Promise<PaperLineGrid | CustomMockupPageGrids | null | undefined> {
  if (manuscript.paper.category === 'mockup' && manuscript.paper.mockupKind === 'custom') {
    const customMockups = useStudioStore.getState().customMockups;
    const saved = manuscript.paper.customMockupId
      ? customMockups.find((m) => m.id === manuscript.paper.customMockupId)
      : undefined;
    if (saved) {
      if (!saved.isLined) return null;
      const offset = saved.lineOffsetPx ?? 0;
      const tilt = saved.lineTiltDeg ?? 0;
      const rightImg = saved.rightLineGrid ? null : await loadImageCached(saved.rightPhotoDataUrl);
      const baseRightGrid = saved.rightLineGrid
        ? saved.rightLineGrid
        : rightImg
          ? detectRuledLinesFromImage(rightImg, saved.rightPhotoDataUrl)
          : null;
      const right = applyLineGridAdjustments(baseRightGrid, offset, tilt);

      if (!saved.leftPhotoDataUrl) {
        return { right };
      }

      const leftImg = saved.leftLineGrid ? null : await loadImageCached(saved.leftPhotoDataUrl);
      const baseLeftGrid = saved.leftLineGrid
        ? saved.leftLineGrid
        : leftImg
          ? detectRuledLinesFromImage(leftImg, saved.leftPhotoDataUrl)
          : null;
      const left = applyLineGridAdjustments(baseLeftGrid, offset, tilt);
      return { right, left };
    }
    if (manuscript.paper.customPhotoDataUrl) {
      const img = await loadImageCached(manuscript.paper.customPhotoDataUrl);
      return img ? detectRuledLinesFromImage(img, manuscript.paper.customPhotoDataUrl) : null;
    }
  }
  return undefined;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFilename(title: string): string {
  return (title.trim() || 'inkcraft-notes')
    .replace(/[^\w\u0600-\u06FF\- ]+/g, '')
    .replace(/\s+/g, '-')
    .toLowerCase();
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.94): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to render PNG blob'))),
      mime,
      quality
    );
  });
}

export async function exportSinglePagePng(
  manuscript: Manuscript,
  face: HandwritingFace,
  pageIndex: number,
  scale = 2
): Promise<void> {
  const measure = document.createElement('canvas').getContext('2d')!;
  const customGrid = await resolveCustomLineGrid(manuscript);
  const pages = paginateManuscript(manuscript, face, measure, customGrid);
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const canvas = document.createElement('canvas');
  await renderPageToCanvas(canvas, page, manuscript, face, pages.length, scale);
  const blob = await canvasToBlob(canvas);
  triggerDownload(blob, `${safeFilename(manuscript.title)}-page-${page.pageIndex + 1}.png`);
}

export async function exportAllPagesZip(
  manuscript: Manuscript,
  face: HandwritingFace,
  scale = 2,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const measure = document.createElement('canvas').getContext('2d')!;
  const customGrid = await resolveCustomLineGrid(manuscript);
  const pages = paginateManuscript(manuscript, face, measure, customGrid);
  const zip = new JSZip();
  const canvas = document.createElement('canvas');

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    await renderPageToCanvas(canvas, pages[i], manuscript, face, pages.length, scale);
    const blob = await canvasToBlob(canvas);
    zip.file(`page-${String(i + 1).padStart(2, '0')}.png`, blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `${safeFilename(manuscript.title)}-pages.zip`);
}

export async function exportAllPagesPdf(
  manuscript: Manuscript,
  face: HandwritingFace,
  scale = 2,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const measure = document.createElement('canvas').getContext('2d')!;
  const customGrid = await resolveCustomLineGrid(manuscript);
  const pages = paginateManuscript(manuscript, face, measure, customGrid);
  const pdfDoc = await PDFDocument.create();
  const canvas = document.createElement('canvas');

  // A4 dimensions in PDF points
  const A4_W = 595.28;
  const A4_H = 841.89;

  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i + 1, pages.length);
    await renderPageToCanvas(canvas, pages[i], manuscript, face, pages.length, scale);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    const bytes = await blob.arrayBuffer();
    const img = await pdfDoc.embedJpg(bytes);
    const page = pdfDoc.addPage([A4_W, A4_H]);
    page.drawImage(img, { x: 0, y: 0, width: A4_W, height: A4_H });
  }

  const pdfBytes = await pdfDoc.save();
  const outBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  triggerDownload(outBlob, `${safeFilename(manuscript.title)}.pdf`);
}

export async function exportAllSpreadsZip(
  manuscript: Manuscript,
  face: HandwritingFace,
  scale = 1.5,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const measure = document.createElement('canvas').getContext('2d')!;
  const customGrid = await resolveCustomLineGrid(manuscript);
  const pages = paginateManuscript(manuscript, face, measure, customGrid);
  const direction = pages[0]?.direction ?? 'ltr';
  const spreads = buildSpreadPairs(pages.length, direction);
  const zip = new JSZip();
  const canvas = document.createElement('canvas');

  for (let i = 0; i < spreads.length; i++) {
    onProgress?.(i + 1, spreads.length);
    await renderSpreadToCanvas(canvas, spreads[i], pages, manuscript, face, pages.length, scale);
    const blob = await canvasToBlob(canvas);
    zip.file(`spread-${String(i + 1).padStart(2, '0')}.png`, blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `${safeFilename(manuscript.title)}-spreads.zip`);
}

export async function exportAllSpreadsPdf(
  manuscript: Manuscript,
  face: HandwritingFace,
  scale = 1.5,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const measure = document.createElement('canvas').getContext('2d')!;
  const customGrid = await resolveCustomLineGrid(manuscript);
  const pages = paginateManuscript(manuscript, face, measure, customGrid);
  const direction = pages[0]?.direction ?? 'ltr';
  const spreads = buildSpreadPairs(pages.length, direction);
  const pdfDoc = await PDFDocument.create();
  const canvas = document.createElement('canvas');

  // Landscape A3 open-book spread dimensions in PDF points
  const SPREAD_W = 1190.55;
  const SPREAD_H = 841.89;

  for (let i = 0; i < spreads.length; i++) {
    onProgress?.(i + 1, spreads.length);
    await renderSpreadToCanvas(canvas, spreads[i], pages, manuscript, face, pages.length, scale);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
    const bytes = await blob.arrayBuffer();
    const img = await pdfDoc.embedJpg(bytes);
    const page = pdfDoc.addPage([SPREAD_W, SPREAD_H]);
    page.drawImage(img, { x: 0, y: 0, width: SPREAD_W, height: SPREAD_H });
  }

  const pdfBytes = await pdfDoc.save();
  const outBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  triggerDownload(outBlob, `${safeFilename(manuscript.title)}-spreads.pdf`);
}
