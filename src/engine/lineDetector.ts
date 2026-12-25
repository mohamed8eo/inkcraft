import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, MM_TO_PX } from '../data/catalog';
import { MOCKUP_LINE_GRIDS } from '../data/mockupLineGrids';
import type {
  CustomMockup,
  PaperBounds,
  PaperConfig,
  PaperLineGrid,
  PhotoLightingProfile,
  RuledLineGuide,
} from '../types/studio';

export interface CustomMockupPageGrids {
  right: PaperLineGrid | null;
  left?: PaperLineGrid | null;
}

/**
 * Single source of truth for picking which photo side of a Facing-Page Pair
 * is shown on a given page index and reading direction.
 */
export function resolveCustomMockupSide(
  saved: Pick<CustomMockup, 'leftPhotoDataUrl' | 'swapSides'>,
  pageIndex: number,
  direction: 'ltr' | 'rtl'
): 'right' | 'left' {
  if (!saved.leftPhotoDataUrl) return 'right';
  const useRight =
    direction === 'ltr' ? pageIndex % 2 === 0 : pageIndex % 2 === 1;
  const pickRight = saved.swapSides ? !useRight : useRight;
  return pickRight ? 'right' : 'left';
}

export function isCustomMockupPageGrids(
  value: PaperLineGrid | CustomMockupPageGrids | null | undefined
): value is CustomMockupPageGrids {
  return Boolean(value && typeof value === 'object' && 'right' in value);
}

/**
 * Resolve the exact ruled-line grid for a specific page index.
 * Handles custom Facing-Page Pairs (distinct Left/Right grids), single-photo
 * mockups, built-in mockups, and procedural flat ruled sheets.
 */
export function resolvePageLineGrid(
  paper: PaperConfig,
  customMockups: CustomMockup[] | undefined,
  pageIndex: number,
  direction: 'ltr' | 'rtl',
  rawBaseLineH: number,
  topOffsetPx: number,
  override?: PaperLineGrid | CustomMockupPageGrids | null
): PaperLineGrid | null {
  if (override !== undefined) {
    if (isCustomMockupPageGrids(override)) {
      const saved =
        paper.category === 'mockup' && paper.mockupKind === 'custom' && paper.customMockupId
          ? customMockups?.find((m) => m.id === paper.customMockupId)
          : undefined;
      if (saved && saved.leftPhotoDataUrl) {
        const side = resolveCustomMockupSide(saved, pageIndex, direction);
        return side === 'left' ? (override.left ?? override.right) : override.right;
      }
      return override.right;
    }
    return override;
  }

  if (paper.category === 'mockup' && paper.mockupKind === 'custom') {
    const saved = paper.customMockupId
      ? customMockups?.find((m) => m.id === paper.customMockupId)
      : undefined;
    if (saved) {
      if (!saved.isLined) return null;
      const side = resolveCustomMockupSide(saved, pageIndex, direction);
      const rawGrid =
        side === 'left'
          ? (saved.leftLineGrid ?? saved.rightLineGrid ?? null)
          : (saved.rightLineGrid ?? null);
      return applyLineGridAdjustments(
        rawGrid,
        saved.lineOffsetPx ?? 0,
        saved.lineTiltDeg ?? 0
      );
    }
    return null;
  }

  return getStaticPaperLineGrid(paper, rawBaseLineH, topOffsetPx);
}

export interface DetectedPageGeometry {
  paperBounds: PaperBounds;
  suggestedMarginsMm: { top: number; right: number; bottom: number; left: number };
  lineGrid: PaperLineGrid | null;
  lighting: PhotoLightingProfile;
}

const detectedGridCache = new Map<string, PaperLineGrid | null>();
const detectedGeometryCache = new Map<string, DetectedPageGeometry>();

/**
 * Evaluate the Y coordinate of a curved/tilted ruled line at canonical X position `x`.
 * Uses quadratic Lagrange interpolation across (xLeft, yLeft), (xMid, yMid), (xRight, yRight).
 * Automatically mirrors horizontally when `flipX` is true (even notebook pages).
 */
export function evalRuledLineY(
  grid: PaperLineGrid,
  line: RuledLineGuide,
  x: number,
  flipX = false
): number {
  const sx = flipX ? CANONICAL_PAGE_WIDTH - x : x;
  const x0 = grid.xLeft;
  const x1 = grid.xMid;
  const x2 = grid.xRight;

  const l0 = ((sx - x1) * (sx - x2)) / ((x0 - x1) * (x0 - x2));
  const l1 = ((sx - x0) * (sx - x2)) / ((x1 - x0) * (x1 - x2));
  const l2 = ((sx - x0) * (sx - x1)) / ((x2 - x0) * (x2 - x1));
  return line.yLeft * l0 + line.yMid * l1 + line.yRight * l2;
}

/**
 * Evaluate the analytical local slope (dy/dx) of a ruled line at canonical X position `x`.
 * Negated when `flipX` is true so rotated handwriting follows the mirrored page slant.
 */
export function evalRuledLineSlope(
  grid: PaperLineGrid,
  line: RuledLineGuide,
  x: number,
  flipX = false
): number {
  const sx = flipX ? CANONICAL_PAGE_WIDTH - x : x;
  const x0 = grid.xLeft;
  const x1 = grid.xMid;
  const x2 = grid.xRight;

  const dl0 = (2 * sx - x1 - x2) / ((x0 - x1) * (x0 - x2));
  const dl1 = (2 * sx - x0 - x2) / ((x1 - x0) * (x1 - x2));
  const dl2 = (2 * sx - x0 - x1) / ((x2 - x0) * (x2 - x1));
  const slope = line.yLeft * dl0 + line.yMid * dl1 + line.yRight * dl2;
  return flipX ? -slope : slope;
}

/**
 * Apply optional user manual baseline offset (px) and tilt override (deg)
 * on top of an auto-detected ruled line grid without mutating the cached grid.
 */
export function applyLineGridAdjustments(
  grid: PaperLineGrid | null | undefined,
  lineOffsetPx = 0,
  lineTiltDeg = 0
): PaperLineGrid | null {
  if (!grid) return null;
  if (!lineOffsetPx && !lineTiltDeg) return grid;
  const tanTilt = Math.tan((lineTiltDeg * Math.PI) / 180);
  const dxLeft = grid.xLeft - grid.xMid;
  const dxRight = grid.xRight - grid.xMid;
  return {
    ...grid,
    baselineOffsetPx: grid.baselineOffsetPx + lineOffsetPx,
    lines: grid.lines.map((ln) => ({
      yLeft: ln.yLeft + dxLeft * tanTilt,
      yMid: ln.yMid,
      yRight: ln.yRight + dxRight * tanTilt,
    })),
  };
}

/**
 * Single source of truth for flat ruled sheets so drawn lines and text baselines
 * match 1:1 with zero drift.
 */
export function getFlatPaperLineGrid(
  paper: PaperConfig,
  baseLineH: number,
  topOffsetPx: number
): PaperLineGrid | null {
  if (paper.category !== 'flat') return null;

  const spacing =
    paper.flatKind === 'wide-ruled'
      ? Math.max(38, baseLineH)
      : paper.flatKind === 'college-ruled'
        ? Math.max(28, baseLineH * 0.9)
        : Math.max(32, baseLineH);

  const startY = paper.flatKind === 'exam' ? Math.max(96, topOffsetPx) : topOffsetPx;
  const endY = paper.flatKind === 'cornell' ? CANONICAL_PAGE_HEIGHT - 150 : CANONICAL_PAGE_HEIGHT - 44;

  switch (paper.flatKind) {
    case 'ruled':
    case 'college-ruled':
    case 'wide-ruled':
    case 'exam':
    case 'cornell':
      break;
    case 'grid':
    case 'dotted':
    case 'blank':
    default:
      return null;
  }

  const lines: RuledLineGuide[] = [];
  for (let y = startY; y < endY; y += spacing) {
    lines.push({ yLeft: y, yMid: y, yRight: y });
  }
  if (lines.length === 0) return null;

  return {
    xLeft: 40,
    xMid: CANONICAL_PAGE_WIDTH / 2,
    xRight: CANONICAL_PAGE_WIDTH - 40,
    lines,
    avgSpacing: spacing,
    baselineOffsetPx: -1,
  };
}

/**
 * Synchronous ruled-line grid lookup for built-in photographed mockups and flat ruled sheets.
 */
export function getStaticPaperLineGrid(
  paper: PaperConfig,
  baseLineH: number,
  topOffsetPx: number
): PaperLineGrid | null {
  if (paper.category === 'mockup') {
    if (paper.mockupKind === 'custom') return null;
    return MOCKUP_LINE_GRIDS[paper.mockupKind] ?? null;
  }
  return getFlatPaperLineGrid(paper, baseLineH, topOffsetPx);
}

function drawCoverFitToCanvas(img: HTMLImageElement, W: number, H: number): CanvasRenderingContext2D | null {
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const imgRatio = img.width / img.height;
  const pageRatio = W / H;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > pageRatio) {
    sw = img.height * pageRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / pageRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
  return ctx;
}

/**
 * Detects the normalized paper sheet rectangle (0..1) inside a notebook photograph,
 * excluding dark desk surfaces, shadows along the frame edge, and camera borders.
 */
function detectPaperBoundsFromPixels(data: Uint8ClampedArray, W: number, H: number): PaperBounds {
  const colLum = new Float32Array(W);
  const rowLum = new Float32Array(H);

  // Sample center band to estimate the paper's typical brightness (resilient to dark desk borders)
  const centerLums: number[] = [];
  const x0 = Math.round(W * 0.25);
  const x1 = Math.round(W * 0.75);
  const y0 = Math.round(H * 0.25);
  const y1 = Math.round(H * 0.75);
  for (let y = y0; y < y1; y += 6) {
    for (let x = x0; x < x1; x += 6) {
      const idx = (y * W + x) * 4;
      centerLums.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    }
  }
  centerLums.sort((a, b) => a - b);
  const paperRefLum = centerLums.length > 0 ? centerLums[Math.floor(centerLums.length * 0.65)] : 200;
  // Paper rows/cols should be at least ~66% of the interior paper brightness
  const brightThresh = Math.max(72, paperRefLum * 0.66);

  for (let y = 0; y < H; y += 2) {
    let sum = 0;
    let cnt = 0;
    for (let x = Math.round(W * 0.12); x < Math.round(W * 0.88); x += 4) {
      const idx = (y * W + x) * 4;
      sum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      cnt++;
    }
    rowLum[y] = cnt > 0 ? sum / cnt : 0;
    if (y + 1 < H) rowLum[y + 1] = rowLum[y];
  }

  for (let x = 0; x < W; x += 2) {
    let sum = 0;
    let cnt = 0;
    for (let y = Math.round(H * 0.12); y < Math.round(H * 0.88); y += 4) {
      const idx = (y * W + x) * 4;
      sum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      cnt++;
    }
    colLum[x] = cnt > 0 ? sum / cnt : 0;
    if (x + 1 < W) colLum[x + 1] = colLum[x];
  }

  let topPx = 0;
  while (topPx < H * 0.3 && rowLum[topPx] < brightThresh) topPx++;
  let bottomPx = H - 1;
  while (bottomPx > H * 0.7 && rowLum[bottomPx] < brightThresh) bottomPx--;
  let leftPx = 0;
  while (leftPx < W * 0.3 && colLum[leftPx] < brightThresh) leftPx++;
  let rightPx = W - 1;
  while (rightPx > W * 0.7 && colLum[rightPx] < brightThresh) rightPx--;

  // Add a small safe inset (2% of frame) so we stay inside curved paper edges/borders
  const safeX = Math.round(W * 0.015);
  const safeY = Math.round(H * 0.015);
  const left = Math.max(0, Math.min(0.32, (leftPx + safeX) / W));
  const right = Math.max(0, Math.min(0.32, (W - 1 - rightPx + safeX) / W));
  const top = Math.max(0, Math.min(0.32, (topPx + safeY) / H));
  const bottom = Math.max(0, Math.min(0.32, (H - 1 - bottomPx + safeY) / H));

  return { top, right, bottom, left };
}

/**
 * Analyzes lighting, darkness, color tint, and natural sharpness of the photographed paper
 * so ink blending adapts realistically even on dim, shadowed, or soft phone photos.
 */
function analyzePhotoLightingFromPixels(
  data: Uint8ClampedArray,
  W: number,
  H: number,
  bounds: PaperBounds
): PhotoLightingProfile {
  const xStart = Math.round(W * (bounds.left + 0.06));
  const xEnd = Math.round(W * (1 - bounds.right - 0.06));
  const yStart = Math.round(H * (bounds.top + 0.08));
  const yEnd = Math.round(H * (1 - bounds.bottom - 0.08));

  let sumLum = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumSq = 0;
  let lapSum = 0;
  let cnt = 0;

  for (let y = yStart; y < yEnd; y += 6) {
    for (let x = xStart; x < xEnd; x += 6) {
      const idx = (y * W + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLum += lum;
      sumR += r;
      sumG += g;
      sumB += b;
      sumSq += lum * lum;
      cnt++;

      // Tiny horizontal edge energy proxy for natural photo softness
      if (x + 2 < xEnd) {
        const nIdx = (y * W + x + 2) * 4;
        const nLum = 0.299 * data[nIdx] + 0.587 * data[nIdx + 1] + 0.114 * data[nIdx + 2];
        lapSum += Math.abs(lum - nLum);
      }
    }
  }

  if (cnt === 0) {
    return {
      meanLum: 210,
      lumSpread: 18,
      darkness: 0.18,
      tintR: 212,
      tintG: 210,
      tintB: 204,
      softness: 0.52,
    };
  }

  const meanLum = sumLum / cnt;
  const variance = Math.max(0, sumSq / cnt - meanLum * meanLum);
  const lumSpread = Math.sqrt(variance);
  // Darkness: 0 at bright white paper (235+), ramps to 1 on dim indoor photos (~90)
  const darkness = Math.max(0, Math.min(1, (230 - meanLum) / 135));
  const avgEdge = lapSum / cnt;
  // Softer photos have lower local gradient energy -> slightly higher ink blur match
  const softness = Math.max(0.45, Math.min(1.05, 0.92 - avgEdge * 0.04));

  return {
    meanLum: Math.round(meanLum),
    lumSpread: Math.round(lumSpread * 10) / 10,
    darkness: Math.round(darkness * 100) / 100,
    tintR: Math.round(sumR / cnt),
    tintG: Math.round(sumG / cnt),
    tintB: Math.round(sumB / cnt),
    softness: Math.round(softness * 100) / 100,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Full page-geometry analyzer for user-uploaded notebook photos:
 * 1. Detects the physical paper bounds (excluding dark desk margins).
 * 2. Measures the photo's lighting/darkness profile for adaptive ink blending.
 * 3. Samples 5 interior vertical strips (skipping decorative borders & header boxes)
 *    to reconstruct curved/tilted ruled lines with median-slope outlier rejection.
 * 4. Computes safe suggested margins (mm) so text starts cleanly on the first ruled line.
 */
export function detectPageGeometryFromImage(
  img: HTMLImageElement,
  cacheKey: string
): DetectedPageGeometry {
  const cached = detectedGeometryCache.get(cacheKey);
  if (cached) return cached;

  const fallback: DetectedPageGeometry = {
    paperBounds: { top: 0.04, right: 0.04, bottom: 0.04, left: 0.04 },
    suggestedMarginsMm: { top: 26, right: 20, bottom: 24, left: 20 },
    lineGrid: null,
    lighting: {
      meanLum: 200,
      lumSpread: 20,
      darkness: 0.22,
      tintR: 202,
      tintG: 200,
      tintB: 196,
      softness: 0.55,
    },
  };

  try {
    const W = CANONICAL_PAGE_WIDTH;
    const H = CANONICAL_PAGE_HEIGHT;
    const ctx = drawCoverFitToCanvas(img, W, H);
    if (!ctx) return fallback;
    const data = ctx.getImageData(0, 0, W, H).data;

    // 1. Paper interior bounds & lighting profile
    const paperBounds = detectPaperBoundsFromPixels(data, W, H);
    const lighting = analyzePhotoLightingFromPixels(data, W, H, paperBounds);

    // 2. Interior-only sampling zone (skips outer decorative frames & top header row)
    const paperLeftPx = paperBounds.left * W;
    const paperRightPx = W * (1 - paperBounds.right);
    const paperTopPx = paperBounds.top * H;
    const paperBottomPx = H * (1 - paperBounds.bottom);
    const paperW = Math.max(120, paperRightPx - paperLeftPx);
    const paperH = Math.max(200, paperBottomPx - paperTopPx);

    // Skip 11% from each side (borders/pink frames/spiral) and 13% from top (header title box)
    const innerLeft = paperLeftPx + paperW * 0.11;
    const innerRight = paperRightPx - paperW * 0.11;
    const yMin = Math.max(16, Math.round(paperTopPx + paperH * 0.11));
    const yMax = Math.min(H - 16, Math.round(paperBottomPx - paperH * 0.07));

    // 5 horizontal strips for robust quadratic curve fitting
    const stripXs = [0, 0.25, 0.5, 0.75, 1].map((t) =>
      Math.round(innerLeft + (innerRight - innerLeft) * t)
    );
    const xLeft = stripXs[0];
    const xMid = stripXs[2];
    const xRight = stripXs[4];
    const stripW = Math.max(28, Math.round(Math.min(54, paperW * 0.075)));

    const findPeaks = (xc: number): number[] => {
      const xs = Math.max(0, Math.round(xc - stripW / 2));
      const xe = Math.min(W, Math.round(xc + stripW / 2));
      const span = Math.max(1, xe - xs);
      const profile: number[] = [];
      for (let y = yMin; y < yMax; y++) {
        let sum = 0;
        const rowOff = y * W * 4;
        for (let x = xs; x < xe; x++) {
          const idx = rowOff + x * 4;
          // Use luminance + slight red suppression so pale pink/red decorative lines don't dominate blue/grey rules
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          sum += 0.299 * r + 0.587 * g + 0.114 * b;
        }
        profile.push(sum / span);
      }

      const sig: number[] = [];
      for (let i = 0; i < profile.length; i++) {
        const lo = Math.max(0, i - 7);
        const hi = Math.min(profile.length, i + 8);
        let bgSum = 0;
        for (let k = lo; k < hi; k++) bgSum += profile[k];
        sig.push(bgSum / (hi - lo) - profile[i]);
      }

      // Adaptive threshold so faint lines on dim/shadowed photos are still detected cleanly
      const minStrength = lighting.darkness > 0.45 ? 2.2 : 2.9;
      const peaks: Array<{ y: number; strength: number }> = [];
      for (let i = 2; i < sig.length - 2; i++) {
        const v = sig[i];
        if (
          v > minStrength &&
          v >= sig[i - 1] &&
          v >= sig[i + 1] &&
          v >= sig[i - 2] &&
          v >= sig[i + 2]
        ) {
          let wSum = 0;
          let ySum = 0;
          for (let k = Math.max(0, i - 2); k < Math.min(sig.length, i + 3); k++) {
            const w = Math.max(0, sig[k]);
            wSum += w;
            ySum += (yMin + k) * w;
          }
          const cy = wSum > 0 ? ySum / wSum : yMin + i;
          const prev = peaks[peaks.length - 1];
          if (!prev || cy - prev.y > 17) {
            peaks.push({ y: Math.round(cy * 100) / 100, strength: v });
          } else if (v > prev.strength) {
            peaks[peaks.length - 1] = { y: Math.round(cy * 100) / 100, strength: v };
          }
          i += 8;
        }
      }
      return peaks.map((p) => p.y);
    };

    const allPeaks = stripXs.map((xc) => findPeaks(xc));
    const pMid = allPeaks[2];

    let lineGrid: PaperLineGrid | null = null;
    if (pMid.length >= 6) {
      const rawDiffs: number[] = [];
      for (let i = 1; i < pMid.length; i++) rawDiffs.push(pMid[i] - pMid[i - 1]);
      const medianSpacing = median(rawDiffs);

      if (medianSpacing >= 16 && medianSpacing <= 82) {
        const matchClosest = (arr: number[], target: number, tol: number): number | null => {
          let best: number | null = null;
          let bestDist = tol;
          for (const v of arr) {
            const d = Math.abs(v - target);
            if (d < bestDist) {
              bestDist = d;
              best = v;
            }
          }
          return best;
        };

        // Estimate global page slope & curve across the 5 strips using median consensus
        const slopesL: number[] = [];
        const slopesR: number[] = [];
        const curveMids: number[] = [];

        const matchedTol = Math.max(12, Math.min(26, medianSpacing * 0.72));
        for (const yM of pMid) {
          const y0 = matchClosest(allPeaks[0], yM, matchedTol);
          const y1 = matchClosest(allPeaks[1], yM, matchedTol);
          const y3 = matchClosest(allPeaks[3], yM, matchedTol);
          const y4 = matchClosest(allPeaks[4], yM, matchedTol);
          if (y0 !== null && y4 !== null) {
            slopesL.push((yM - y0) / (xMid - xLeft));
            slopesR.push((y4 - yM) / (xRight - xMid));
            curveMids.push(yM - (y0 + y4) / 2);
          } else if (y1 !== null && y3 !== null) {
            slopesL.push((yM - y1) / (xMid - stripXs[1]));
            slopesR.push((y3 - yM) / (stripXs[3] - xMid));
            curveMids.push((yM - (y1 + y3) / 2) * 2);
          }
        }

        const medSlopeL = median(slopesL);
        const medSlopeR = median(slopesR);
        // Clamp extreme bogus slopes from noisy edges (max ~9 degrees)
        const safeSlopeL = Math.max(-0.16, Math.min(0.16, medSlopeL));
        const safeSlopeR = Math.max(-0.16, Math.min(0.16, medSlopeR));
        const avgCurveSag = Math.max(-14, Math.min(14, median(curveMids)));

        // Reconstruct smooth, consistent curved lines for every valid mid-page peak
        const filteredMids: number[] = [];
        for (let i = 0; i < pMid.length; i++) {
          const yM = pMid[i];
          if (i === 0 && pMid.length > 1 && pMid[1] - yM > medianSpacing * 1.32) continue;
          if (
            i === pMid.length - 1 &&
            filteredMids.length > 0 &&
            yM - filteredMids[filteredMids.length - 1] > medianSpacing * 1.32
          ) {
            break;
          }
          filteredMids.push(yM);
        }

        if (filteredMids.length >= 5) {
          const lines: RuledLineGuide[] = filteredMids.map((yM) => {
            const predL = yM - safeSlopeL * (xMid - xLeft) - avgCurveSag * 0.25;
            const predR = yM + safeSlopeR * (xRight - xMid) - avgCurveSag * 0.25;
            // Blend matched strip peak lightly with global curve consensus so each line follows real page warp without jumping
            const mL = matchClosest(allPeaks[0], predL, 6.5);
            const mR = matchClosest(allPeaks[4], predR, 6.5);
            return {
              yLeft: mL !== null ? Math.round((mL * 0.4 + predL * 0.6) * 100) / 100 : Math.round(predL * 100) / 100,
              yMid: Math.round(yM * 100) / 100,
              yRight: mR !== null ? Math.round((mR * 0.4 + predR * 0.6) * 100) / 100 : Math.round(predR * 100) / 100,
            };
          });

          const cleanDiffs: number[] = [];
          for (let i = 1; i < lines.length; i++) {
            const d = lines[i].yMid - lines[i - 1].yMid;
            if (d > medianSpacing * 0.72 && d < medianSpacing * 1.28) cleanDiffs.push(d);
          }
          const avgSpacing =
            cleanDiffs.length > 0
              ? Math.round((cleanDiffs.reduce((a, b) => a + b, 0) / cleanDiffs.length) * 100) / 100
              : Math.round(medianSpacing * 100) / 100;

          lineGrid = {
            xLeft,
            xMid,
            xRight,
            lines,
            avgSpacing,
            baselineOffsetPx: -2,
          };
        }
      }
    }

    // 3. Auto-suggested margins (mm) that clear desk edges, decorative borders & header boxes
    const suggestedTopPx = lineGrid
      ? Math.max(paperTopPx + paperH * 0.09, lineGrid.lines[0].yMid - lineGrid.avgSpacing * 0.85)
      : paperTopPx + paperH * 0.13;
    const suggestedBottomPx = lineGrid
      ? Math.max(paperBottomPx - (lineGrid.lines[lineGrid.lines.length - 1].yMid + lineGrid.avgSpacing * 0.35), paperH * 0.05)
      : paperH * 0.08;

    const suggestedMarginsMm = {
      top: Math.max(10, Math.min(85, Math.round(suggestedTopPx / MM_TO_PX))),
      bottom: Math.max(10, Math.min(85, Math.round((H - paperBottomPx + suggestedBottomPx * 0.35) / MM_TO_PX))),
      left: Math.max(10, Math.min(80, Math.round((paperLeftPx + paperW * 0.095) / MM_TO_PX))),
      right: Math.max(10, Math.min(80, Math.round((W - paperRightPx + paperW * 0.095) / MM_TO_PX))),
    };

    const result: DetectedPageGeometry = {
      paperBounds,
      suggestedMarginsMm,
      lineGrid,
      lighting,
    };
    detectedGeometryCache.set(cacheKey, result);
    detectedGridCache.set(cacheKey, lineGrid);
    return result;
  } catch {
    return fallback;
  }
}

/**
 * Backward-compatible helper returning just the detected curved ruled-line grid.
 */
export function detectRuledLinesFromImage(
  img: HTMLImageElement,
  cacheKey: string
): PaperLineGrid | null {
  if (detectedGridCache.has(cacheKey)) {
    return detectedGridCache.get(cacheKey) ?? null;
  }
  return detectPageGeometryFromImage(img, cacheKey).lineGrid;
}

/**
 * Crops a notebook photo data URL cleanly to its detected paper boundary
 * (used by the optional "Crop to paper" toggle in Custom Studio).
 */
export async function cropImageDataUrlToBounds(
  dataUrl: string,
  bounds: PaperBounds
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const W = CANONICAL_PAGE_WIDTH;
      const H = CANONICAL_PAGE_HEIGHT;
      const ctx = drawCoverFitToCanvas(img, W, H);
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      const sx = Math.max(0, Math.round(bounds.left * W));
      const sy = Math.max(0, Math.round(bounds.top * H));
      const sw = Math.max(100, Math.round((1 - bounds.left - bounds.right) * W));
      const sh = Math.max(100, Math.round((1 - bounds.top - bounds.bottom) * H));

      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const octx = out.getContext('2d')!;
      octx.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, W, H);
      resolve(out.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
