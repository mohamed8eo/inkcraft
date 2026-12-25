import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH } from '../data/catalog';
import { MOCKUP_LINE_GRIDS } from '../data/mockupLineGrids';
import type { PaperConfig, PaperLineGrid, RuledLineGuide } from '../types/studio';

const detectedGridCache = new Map<string, PaperLineGrid | null>();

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

  let startY = topOffsetPx;
  let endY = CANONICAL_PAGE_HEIGHT - 44;

  switch (paper.flatKind) {
    case 'ruled':
    case 'college-ruled':
    case 'wide-ruled':
      break;
    case 'exam':
      startY = Math.max(96, topOffsetPx);
      break;
    case 'cornell':
      endY = CANONICAL_PAGE_HEIGHT - 150;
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

/**
 * Automatic 3-strip ruled-line detector for user-uploaded custom notebook photographs.
 * Cover-fits the image to canonical 840x1188 space, finds horizontal dark-rule peaks
 * across left/mid/right strips, filters page-edge outliers, and caches the result.
 */
export function detectRuledLinesFromImage(
  img: HTMLImageElement,
  cacheKey: string
): PaperLineGrid | null {
  if (detectedGridCache.has(cacheKey)) {
    return detectedGridCache.get(cacheKey) ?? null;
  }

  try {
    const W = CANONICAL_PAGE_WIDTH;
    const H = CANONICAL_PAGE_HEIGHT;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    // Cover-fit identical to drawPaperBackground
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
    const data = ctx.getImageData(0, 0, W, H).data;

    const xLeft = Math.round(W * 0.25);
    const xMid = Math.round(W * 0.5);
    const xRight = Math.round(W * 0.75);
    const stripW = 54;
    const yMin = Math.round(H * 0.08);
    const yMax = Math.round(H * 0.92);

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
          sum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        }
        profile.push(sum / span);
      }

      const sig: number[] = [];
      for (let i = 0; i < profile.length; i++) {
        const lo = Math.max(0, i - 6);
        const hi = Math.min(profile.length, i + 7);
        let bgSum = 0;
        for (let k = lo; k < hi; k++) bgSum += profile[k];
        sig.push(bgSum / (hi - lo) - profile[i]);
      }

      const peaks: Array<{ y: number; strength: number }> = [];
      for (let i = 2; i < sig.length - 2; i++) {
        const v = sig[i];
        if (v > 3.2 && v >= sig[i - 1] && v >= sig[i + 1] && v >= sig[i - 2] && v >= sig[i + 2]) {
          let wSum = 0;
          let ySum = 0;
          for (let k = Math.max(0, i - 2); k < Math.min(sig.length, i + 3); k++) {
            const w = Math.max(0, sig[k]);
            wSum += w;
            ySum += (yMin + k) * w;
          }
          const cy = wSum > 0 ? ySum / wSum : yMin + i;
          const prev = peaks[peaks.length - 1];
          if (!prev || cy - prev.y > 18) {
            peaks.push({ y: Math.round(cy * 100) / 100, strength: v });
          } else if (v > prev.strength) {
            peaks[peaks.length - 1] = { y: Math.round(cy * 100) / 100, strength: v };
          }
          i += 9;
        }
      }
      return peaks.map((p) => p.y);
    };

    const pl = findPeaks(xLeft);
    const pm = findPeaks(xMid);
    const pr = findPeaks(xRight);

    if (pm.length < 6) {
      detectedGridCache.set(cacheKey, null);
      return null;
    }

    // Match left & right peaks closest to each mid peak (tolerance: 14px)
    const matchClosest = (arr: number[], target: number): number => {
      let best = target;
      let bestDist = 14;
      for (const v of arr) {
        const d = Math.abs(v - target);
        if (d < bestDist) {
          bestDist = d;
          best = v;
        }
      }
      return best;
    };

    const rawDiffs: number[] = [];
    for (let i = 1; i < pm.length; i++) rawDiffs.push(pm[i] - pm[i - 1]);
    rawDiffs.sort((a, b) => a - b);
    const medianSpacing = rawDiffs[Math.floor(rawDiffs.length / 2)];
    if (medianSpacing < 16 || medianSpacing > 80) {
      detectedGridCache.set(cacheKey, null);
      return null;
    }

    const lines: RuledLineGuide[] = [];
    for (let i = 0; i < pm.length; i++) {
      const yM = pm[i];
      if (i === pm.length - 1 && lines.length > 0 && yM - lines[lines.length - 1].yMid > medianSpacing * 1.25) {
        break;
      }
      if (i === 0 && pm.length > 1 && pm[1] - yM > medianSpacing * 1.25) {
        continue;
      }
      lines.push({
        yLeft: matchClosest(pl, yM),
        yMid: yM,
        yRight: matchClosest(pr, yM),
      });
    }

    if (lines.length < 5) {
      detectedGridCache.set(cacheKey, null);
      return null;
    }

    const diffs: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const d = lines[i].yMid - lines[i - 1].yMid;
      if (d > medianSpacing * 0.75 && d < medianSpacing * 1.25) diffs.push(d);
    }
    const avgSpacing =
      diffs.length > 0
        ? Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 100) / 100
        : medianSpacing;

    const result: PaperLineGrid = {
      xLeft,
      xMid,
      xRight,
      lines,
      avgSpacing,
      baselineOffsetPx: -1,
    };
    detectedGridCache.set(cacheKey, result);
    return result;
  } catch {
    detectedGridCache.set(cacheKey, null);
    return null;
  }
}
