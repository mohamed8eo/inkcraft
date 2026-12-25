import type { GlyphEntry, GlyphSet } from '../types/studio';

export const SHEET_1_CHARS: string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
  'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T',
  'U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3',
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j',
  'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
  'u', 'v', 'w', 'x', 'y', 'z', '4', '5', '6', '7',
  '8', '9', '.', ',', '!', '?', "'", '-', ':', ';',
];

export const SHEET_2_CHARS: string[] = [
  '(', ')', '"', '/', '@', '#', '&', '+', '=', '_',
  'e', 't', 'a', 'o', 'i', 'n', 's', 'r', 'h', 'l',
  'd', 'c', 'u', 'm', 'f', 'p', 'g', 'w', 'y', 'b',
];

const SHEET_W = 1654;
const SHEET_H = 2339;
const MARKER_SIZE = 58;
const MARKER_MARGIN = 64;
const COLS = 10;

const DESCENDERS = new Set(['g', 'j', 'p', 'q', 'y', ',', ';']);
const SHORT_MARKS = new Set(['.', ',', "'", '-', ':', ';', '"']);
const LOWERCASE_ASC = new Set(['b', 'd', 'f', 'h', 'k', 'l', 't']);
const UPPER_OR_NUM = new Set([
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!()?/@#&+=_'.split(''),
]);

interface SheetLayout {
  rows: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  cellW: number;
  cellH: number;
  labelH: number;
  chars: string[];
}

function getSheetLayout(sheetIndex: 1 | 2): SheetLayout {
  const chars = sheetIndex === 1 ? SHEET_1_CHARS : SHEET_2_CHARS;
  const rows = Math.ceil(chars.length / COLS);
  const gridX = 112;
  const gridY = 360;
  const gridW = SHEET_W - gridX * 2;
  const cellW = gridW / COLS;
  const cellH = sheetIndex === 1 ? 236 : 260;
  const gridH = rows * cellH;
  const labelH = 42;
  return { rows, gridX, gridY, gridW, gridH, cellW, cellH, labelH, chars };
}

function defaultBaselineRatio(ch: string): number {
  if (DESCENDERS.has(ch)) return 0.72;
  if (ch === "'" || ch === '"') return 1.8; // floats near cap height
  if (ch === '-') return 1.25;
  return 0.92;
}

function defaultHeightRatio(ch: string): number {
  if (UPPER_OR_NUM.has(ch)) return 0.72;
  if (LOWERCASE_ASC.has(ch)) return 0.72;
  if (DESCENDERS.has(ch)) return 0.68;
  if (ch === '.' || ch === ',') return 0.18;
  if (ch === "'" || ch === '"') return 0.24;
  if (ch === '-') return 0.1;
  if (ch === ':' || ch === ';') return 0.42;
  return 0.5;
}

/**
 * Generates a high-DPI printable A4 PNG Guided Template Sheet with 4 black
 * square corner alignment markers, clear writing instructions, and labeled boxes.
 */
export function generateTemplateSheetDataUrl(sheetIndex: 1 | 2): string {
  const c = document.createElement('canvas');
  c.width = SHEET_W;
  c.height = SHEET_H;
  const ctx = c.getContext('2d')!;

  // White paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);

  // 4 solid corner fiducial markers (for perspective/crop alignment)
  ctx.fillStyle = '#111111';
  const corners = [
    [MARKER_MARGIN, MARKER_MARGIN],
    [SHEET_W - MARKER_MARGIN - MARKER_SIZE, MARKER_MARGIN],
    [MARKER_MARGIN, SHEET_H - MARKER_MARGIN - MARKER_SIZE],
    [SHEET_W - MARKER_MARGIN - MARKER_SIZE, SHEET_H - MARKER_MARGIN - MARKER_SIZE],
  ];
  for (const [mx, my] of corners) {
    ctx.fillRect(mx, my, MARKER_SIZE, MARKER_SIZE);
  }

  // Header & instructions
  ctx.fillStyle = '#1b2026';
  ctx.font = 'bold 48px "Inter", system-ui, sans-serif';
  ctx.fillText(
    sheetIndex === 1
      ? 'Inkcraft — Handwriting Sheet 1 (Core)'
      : 'Inkcraft — Handwriting Sheet 2 (Variants & Symbols)',
    154,
    132
  );

  ctx.fillStyle = '#4f5660';
  ctx.font = '26px "Inter", system-ui, sans-serif';
  ctx.fillText(
    '1. Write each letter inside its box with a dark pen (black or dark blue).',
    154,
    190
  );
  ctx.fillText(
    '2. Rest letters lightly on the dashed line. Avoid touching the box borders.',
    154,
    228
  );
  ctx.fillText(
    '3. Take a flat, well-lit photo showing all 4 black corner squares clearly.',
    154,
    266
  );
  if (sheetIndex === 2) {
    ctx.fillStyle = '#245c43';
    ctx.font = 'bold 24px "Inter", system-ui, sans-serif';
    ctx.fillText(
      'Rows 2–3 are second versions of common letters so your writing varies naturally!',
      154,
      308
    );
  }

  // Cell grid
  const layout = getSheetLayout(sheetIndex);
  for (let idx = 0; idx < layout.chars.length; idx++) {
    const ch = layout.chars[idx];
    const row = Math.floor(idx / COLS);
    const col = idx % COLS;
    const x = layout.gridX + col * layout.cellW;
    const y = layout.gridY + row * layout.cellH;
    const isVariantRow = sheetIndex === 2 && row >= 1;

    // Label header strip
    ctx.fillStyle = isVariantRow ? '#edf6f1' : '#f3f1ec';
    ctx.fillRect(x, y, layout.cellW, layout.labelH);

    ctx.fillStyle = isVariantRow ? '#245c43' : '#1b2026';
    ctx.font = 'bold 24px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = isVariantRow ? `${ch} (var 2)` : ch;
    ctx.fillText(label, x + layout.cellW / 2, y + layout.labelH / 2 + 1);

    // Subtle baseline guide at 72% inside writing area
    const writeTop = y + layout.labelH;
    const writeH = layout.cellH - layout.labelH;
    const baseLineY = writeTop + writeH * 0.72;
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(35, 71, 168, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, baseLineY);
    ctx.lineTo(x + layout.cellW - 12, baseLineY);
    ctx.stroke();
    ctx.restore();

    // Cell border
    ctx.strokeStyle = '#1e242b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, layout.cellW, layout.cellH);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#6c737c';
  ctx.font = '22px "Inter", system-ui, sans-serif';
  ctx.fillText(
    'Processed privately in your browser — never uploaded to any server.',
    layout.gridX,
    SHEET_H - 96
  );

  return c.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Rotates an image data URL by 90 / -90 / 180 degrees client-side.
 */
export async function rotateImageDataUrl(
  dataUrl: string,
  degrees: 90 | -90 | 180
): Promise<string> {
  const img = await loadHtmlImage(dataUrl);
  if (!img) return dataUrl;
  const c = document.createElement('canvas');
  const swap = degrees === 90 || degrees === -90;
  c.width = swap ? img.height : img.width;
  c.height = swap ? img.width : img.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return c.toDataURL('image/jpeg', 0.9);
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Finds the center of the darkest square fiducial marker inside a quadrant of the image.
 */
function findCornerMarkerCenter(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  qx0: number,
  qy0: number,
  qx1: number,
  qy1: number
): { x: number; y: number } | null {
  // Sample luminance threshold from the quadrant
  let minLum = 255;
  let maxLum = 0;
  for (let y = qy0; y < qy1; y += 3) {
    for (let x = qx0; x < qx1; x += 3) {
      const i = (y * w + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
  }
  if (maxLum - minLum < 45) return null;
  const thresh = minLum + (maxLum - minLum) * 0.3;

  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (let y = qy0; y < qy1; y += 2) {
    for (let x = qx0; x < qx1; x += 2) {
      const i = (y * w + x) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (lum < thresh) {
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }
  if (count < 40) return null;
  return { x: sumX / count, y: sumY / count };
}

/**
 * Bilinear mapping from canonical template sheet coordinates (sx, sy) into photo coordinates
 * using the 4 detected fiducial marker centers.
 */
function mapSheetToPhoto(
  sx: number,
  sy: number,
  tl: { x: number; y: number },
  tr: { x: number; y: number },
  bl: { x: number; y: number },
  br: { x: number; y: number }
): { x: number; y: number } {
  const m0x = MARKER_MARGIN + MARKER_SIZE / 2;
  const m0y = MARKER_MARGIN + MARKER_SIZE / 2;
  const m1x = SHEET_W - MARKER_MARGIN - MARKER_SIZE / 2;
  const m1y = SHEET_H - MARKER_MARGIN - MARKER_SIZE / 2;
  const u = (sx - m0x) / (m1x - m0x);
  const v = (sy - m0y) / (m1y - m0y);

  const topX = tl.x + (tr.x - tl.x) * u;
  const topY = tl.y + (tr.y - tl.y) * u;
  const botX = bl.x + (br.x - bl.x) * u;
  const botY = bl.y + (br.y - bl.y) * u;

  return {
    x: topX + (botX - topX) * v,
    y: topY + (botY - topY) * v,
  };
}

/**
 * Strips paper background from an RGBA image canvas, producing a trimmed monochrome
 * alpha-mask PNG data URL + layout ratios.
 */
function normalizeAlphaMaskToGlyph(
  canvas: HTMLCanvasElement,
  ch: string,
  fromDrawingCanvas = false
): GlyphEntry | null {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Determine paper background luminance (percentile near top brightness)
  const alphas = new Float32Array(w * h);
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  let inkPixels = 0;

  if (fromDrawingCanvas) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = d[idx + 3] / 255;
        if (a > 0.08) {
          alphas[y * w + x] = a;
          inkPixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    let lumSum = 0;
    let lumCount = 0;
    for (let i = 0; i < d.length; i += 16) {
      lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      lumCount++;
    }
    const avgLum = lumCount > 0 ? lumSum / lumCount : 220;
    // Ignore very bright background and dashed blue guide line noise
    const bgCutoff = Math.max(95, avgLum - 32);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Skip faint blue dashed baseline rule
        const isFaintBlueRule = b - r > 22 && lum > bgCutoff - 25;
        if (lum < bgCutoff && !isFaintBlueRule) {
          const strength = Math.min(1, Math.max(0, (bgCutoff - lum) / (bgCutoff * 0.55)));
          if (strength > 0.16) {
            alphas[y * w + x] = strength;
            inkPixels++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
  }

  // Blank box check
  if (inkPixels < (fromDrawingCanvas ? 8 : 22) || maxX <= minX || maxY <= minY) {
    return null;
  }

  const pad = 4;
  const tx = Math.max(0, minX - pad);
  const ty = Math.max(0, minY - pad);
  const tw = Math.min(w - tx, maxX - minX + 1 + pad * 2);
  const th = Math.min(h - ty, maxY - minY + 1 + pad * 2);

  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  const octx = out.getContext('2d')!;
  const outImg = octx.createImageData(tw, th);
  const od = outImg.data;

  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      const a = alphas[(ty + y) * w + (tx + x)];
      if (a > 0) {
        const idx = (y * tw + x) * 4;
        od[idx] = 0;
        od[idx + 1] = 0;
        od[idx + 2] = 0;
        od[idx + 3] = Math.round(Math.min(1, a) * 255);
      }
    }
  }
  octx.putImageData(outImg, 0, 0);

  const heightRatio = defaultHeightRatio(ch);
  const aspect = tw / Math.max(1, th);
  const minAdvance = SHORT_MARKS.has(ch) ? 0.2 : 0.28;
  const advanceRatio = Math.max(minAdvance, Math.min(1.05, aspect * heightRatio + 0.08));

  return {
    dataUrl: out.toDataURL('image/png'),
    advanceRatio,
    heightRatio,
    baselineRatio: defaultBaselineRatio(ch),
    baselineNudge: 0,
  };
}

/**
 * Extracts glyphs from a photographed Guided Template Sheet (Sheet 1 or 2).
 */
export function extractGlyphsFromTemplateImage(
  img: HTMLImageElement,
  sheetIndex: 1 | 2
): { glyphs: Record<string, GlyphEntry[]>; count: number; markersFound: boolean } {
  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0, w, h);
  const imgData = sctx.getImageData(0, 0, w, h).data;

  // Detect 4 corner fiducial markers in outer quadrant strips
  const qw = Math.round(w * 0.22);
  const qh = Math.round(h * 0.16);
  const tl = findCornerMarkerCenter(imgData, w, h, 0, 0, qw, qh);
  const tr = findCornerMarkerCenter(imgData, w, h, w - qw, 0, w, qh);
  const bl = findCornerMarkerCenter(imgData, w, h, 0, h - qh, qw, h);
  const br = findCornerMarkerCenter(imgData, w, h, w - qw, h - qh, w, h);

  const markersFound = Boolean(tl && tr && bl && br);
  const fallbackTL = { x: w * 0.056, y: h * 0.04 };
  const fallbackTR = { x: w * 0.944, y: h * 0.04 };
  const fallbackBL = { x: w * 0.056, y: h * 0.96 };
  const fallbackBR = { x: w * 0.944, y: h * 0.96 };

  const cTL = tl ?? fallbackTL;
  const cTR = tr ?? fallbackTR;
  const cBL = bl ?? fallbackBL;
  const cBR = br ?? fallbackBR;

  const layout = getSheetLayout(sheetIndex);
  const glyphs: Record<string, GlyphEntry[]> = {};
  let count = 0;

  const cellCanvas = document.createElement('canvas');
  const cw = 96;
  const chPx = 112;
  cellCanvas.width = cw;
  cellCanvas.height = chPx;
  const cctx = cellCanvas.getContext('2d', { willReadFrequently: true })!;

  for (let idx = 0; idx < layout.chars.length; idx++) {
    const ch = layout.chars[idx];
    const row = Math.floor(idx / COLS);
    const col = idx % COLS;

    // Inset inside cell to skip printed box borders & header label strip
    const sx0 = layout.gridX + col * layout.cellW + 16;
    const sy0 = layout.gridY + row * layout.cellH + layout.labelH + 14;
    const sx1 = layout.gridX + (col + 1) * layout.cellW - 16;
    const sy1 = layout.gridY + (row + 1) * layout.cellH - 14;

    const p0 = mapSheetToPhoto(sx0, sy0, cTL, cTR, cBL, cBR);
    const p1 = mapSheetToPhoto(sx1, sy1, cTL, cTR, cBL, cBR);

    const rx = Math.max(0, Math.round(Math.min(p0.x, p1.x)));
    const ry = Math.max(0, Math.round(Math.min(p0.y, p1.y)));
    const rw = Math.min(w - rx, Math.max(8, Math.round(Math.abs(p1.x - p0.x))));
    const rh = Math.min(h - ry, Math.max(8, Math.round(Math.abs(p1.y - p0.y))));

    cctx.clearRect(0, 0, cw, chPx);
    cctx.drawImage(srcCanvas, rx, ry, rw, rh, 0, 0, cw, chPx);

    const entry = normalizeAlphaMaskToGlyph(cellCanvas, ch, false);
    if (entry) {
      if (!glyphs[ch]) glyphs[ch] = [];
      glyphs[ch].push(entry);
      count++;
    }
  }

  return { glyphs, count, markersFound };
}

/**
 * Converts an on-screen drawing canvas into a normalized monochrome alpha-mask GlyphEntry.
 */
export function canvasToGlyphEntry(
  canvas: HTMLCanvasElement,
  ch: string
): GlyphEntry | null {
  return normalizeAlphaMaskToGlyph(canvas, ch, true);
}

// --- In-memory image & tinted-glyph cache for fast synchronous Canvas 2D rendering ---

const glyphImgCache = new Map<string, HTMLImageElement>();
const tintCache = new Map<string, HTMLCanvasElement>();

export async function preloadGlyphSetImages(glyphSet?: GlyphSet): Promise<void> {
  if (!glyphSet?.glyphs) return;
  const tasks: Promise<void>[] = [];
  for (const variants of Object.values(glyphSet.glyphs)) {
    for (const g of variants) {
      if (!g.dataUrl || glyphImgCache.has(g.dataUrl)) continue;
      tasks.push(
        loadHtmlImage(g.dataUrl).then((img) => {
          if (img) glyphImgCache.set(g.dataUrl, img);
        })
      );
    }
  }
  if (tasks.length > 0) await Promise.all(tasks);
}

function getTintedGlyphCanvas(dataUrl: string, color: string): HTMLCanvasElement | null {
  const img = glyphImgCache.get(dataUrl);
  if (!img || !img.complete || img.width === 0) return null;

  const key = `${dataUrl.length}:${dataUrl.slice(-24)}:${color}`;
  const cached = tintCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);

  if (tintCache.size > 600) tintCache.clear();
  tintCache.set(key, c);
  return c;
}

export function measureGlyphWord(
  word: string,
  ctx: CanvasRenderingContext2D,
  fontSize: number,
  letterSpacing: number,
  glyphSet: GlyphSet
): number {
  let width = 0;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const variants = glyphSet.glyphs[ch];
    if (variants && variants.length > 0) {
      width += variants[0].advanceRatio * fontSize;
    } else {
      width += ctx.measureText(ch).width;
    }
    if (i < word.length - 1) width += letterSpacing;
  }
  return width;
}

export function drawGlyphWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  startX: number,
  baselineY: number,
  fontSize: number,
  letterSpacing: number,
  inkColor: string,
  alpha: number,
  isBold: boolean,
  glyphSet: GlyphSet,
  rng: () => number,
  baselineJitterPx: number
): void {
  let cx = startX;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = Math.max(0.15, Math.min(1, alpha));

  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const variants = glyphSet.glyphs[ch];
    const jitterY = (rng() - 0.5) * baselineJitterPx;

    if (variants && variants.length > 0) {
      const pick = variants[Math.floor(rng() * variants.length)];
      const tinted = getTintedGlyphCanvas(pick.dataUrl, inkColor);
      const adv = pick.advanceRatio * fontSize;

      if (tinted) {
        const drawH = pick.heightRatio * fontSize;
        const drawW = (tinted.width / Math.max(1, tinted.height)) * drawH;
        const nudgePx = (pick.baselineNudge ?? 0) * fontSize;
        const topY = baselineY - drawH * pick.baselineRatio + jitterY + nudgePx;
        ctx.drawImage(tinted, cx, topY, drawW, drawH);
        if (isBold) {
          ctx.drawImage(tinted, cx + 0.65, topY + 0.15, drawW, drawH);
        }
      } else {
        // Fallback while image is still decoding
        ctx.fillText(ch, cx, baselineY + jitterY);
      }
      cx += adv + letterSpacing;
    } else {
      // Graceful fallback for any missing/blank character
      ctx.textAlign = 'left';
      ctx.fillText(ch, cx, baselineY + jitterY);
      if (isBold) ctx.fillText(ch, cx + 0.45, baselineY + jitterY + 0.15);
      cx += ctx.measureText(ch).width + letterSpacing;
    }
  }

  ctx.globalAlpha = prevAlpha;
}
