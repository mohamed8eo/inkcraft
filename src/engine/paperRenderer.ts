import { CANONICAL_PAGE_HEIGHT, CANONICAL_PAGE_WIDTH, MM_TO_PX, MOCKUP_PAPER_OPTIONS } from '../data/catalog';
import type { CustomMockup, PaperConfig, RealismProfile } from '../types/studio';
import { getFlatPaperLineGrid, resolveCustomMockupSide } from './lineDetector';
import { createSeededRng } from './prng';

const imageCache = new Map<string, HTMLImageElement>();

export function loadImageCached(dataUrl: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(dataUrl);
  if (cached && cached.complete) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

let grainCanvas: HTMLCanvasElement | null = null;

function getGrainPatternCanvas(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const c = document.createElement('canvas');
  c.width = 180;
  c.height = 180;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(c.width, c.height);
  const rng = createSeededRng(424242);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 225 + Math.floor((rng() - 0.5) * 44);
    img.data[i] = v;
    img.data[i + 1] = v - 2;
    img.data[i + 2] = v - 6;
    img.data[i + 3] = 32;
  }
  ctx.putImageData(img, 0, 0);
  grainCanvas = c;
  return c;
}

export function getMockupImageUrl(
  paper: PaperConfig,
  customMockups?: CustomMockup[],
  pageIndex = 0,
  direction: 'ltr' | 'rtl' = 'ltr'
): string | null {
  if (paper.category !== 'mockup') return null;
  if (paper.mockupKind === 'custom') {
    const saved = paper.customMockupId
      ? customMockups?.find((m) => m.id === paper.customMockupId)
      : undefined;
    if (saved) {
      if (saved.leftPhotoDataUrl) {
        const side = resolveCustomMockupSide(saved, pageIndex, direction);
        return side === 'right' ? saved.rightPhotoDataUrl : saved.leftPhotoDataUrl;
      }
      return saved.rightPhotoDataUrl;
    }
    if (paper.customPhotoDataUrl) {
      return paper.customPhotoDataUrl;
    }
  }
  const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind);
  return opt?.imageUrl ?? null;
}

export function getMockupHandOverlayUrl(paper: PaperConfig): string | null {
  if (paper.category !== 'mockup') return null;
  const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind);
  return opt?.handOverlayUrl ?? null;
}

/**
 * Mirror notebook mockup horizontally on even pages (Page 2, 4, 6...) so pages
 * alternate naturally like a real open notebook: Right → Left → Right → Left,
 * keeping the hand naturally coming from the bottom edge.
 * For custom mockups with a distinct Left photo, we don't mirror horizontally.
 */
export function shouldFlipMockupHorizontally(
  paper: PaperConfig,
  pageIndex: number,
  customMockups?: CustomMockup[]
): boolean {
  if (paper.category !== 'mockup') return false;
  if (paper.mockupKind === 'custom') {
    const saved = paper.customMockupId
      ? customMockups?.find((m) => m.id === paper.customMockupId)
      : undefined;
    if (saved?.leftPhotoDataUrl) return false;
    return pageIndex % 2 === 1;
  }
  const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind);
  return Boolean(opt?.alternateHandByPage && pageIndex % 2 === 1);
}

export function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  paper: PaperConfig,
  lineHeightPx: number,
  topOffsetPx: number,
  direction: 'ltr' | 'rtl',
  customPhoto: HTMLImageElement | null,
  flipX = false
): void {
  const W = CANONICAL_PAGE_WIDTH;
  const H = CANONICAL_PAGE_HEIGHT;

  if (paper.category === 'mockup') {
    if (customPhoto) {
      // Cover-fit uploaded or built-in photorealistic notebook photo
      const imgRatio = customPhoto.width / customPhoto.height;
      const pageRatio = W / H;
      let sx = 0;
      let sy = 0;
      let sw = customPhoto.width;
      let sh = customPhoto.height;
      if (imgRatio > pageRatio) {
        sw = customPhoto.height * pageRatio;
        sx = (customPhoto.width - sw) / 2;
      } else {
        sh = customPhoto.width / pageRatio;
        sy = (customPhoto.height - sh) / 2;
      }
      ctx.save();
      if (flipX) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(customPhoto, sx, sy, sw, sh, 0, 0, W, H);
      ctx.restore();
      return;
    }

    const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind) ?? MOCKUP_PAPER_OPTIONS[0];
    // Desk backdrop
    ctx.fillStyle = opt.deskBg;
    ctx.fillRect(0, 0, W, H);

    // Subtle desk wood/fabric gradient
    const deskGrad = ctx.createLinearGradient(0, 0, W, H);
    deskGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
    deskGrad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, 0, W, H);

    // Notebook sheet inset with soft shadow
    const padX = paper.mockupKind === 'spiral-desk' ? 32 : 24;
    const padY = 26;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = opt.tint;
    ctx.fillRect(padX, padY, W - padX * 2, H - padY * 2);
    ctx.restore();

    // Subtle page edge thickness stack
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      ctx.strokeRect(padX + i * 1.5, padY + i * 1.5, W - padX * 2, H - padY * 2);
    }

    // Inner crease shadow on spine side
    const spineGrad = ctx.createLinearGradient(padX, 0, padX + 64, 0);
    spineGrad.addColorStop(0, 'rgba(0,0,0,0.14)');
    spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(padX, padY, 64, H - padY * 2);

    // Draw ruled lines inside notebook sheet
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX, padY, W - padX * 2, H - padY * 2);
    ctx.clip();
    drawRuledLines(ctx, topOffsetPx, Math.max(28, lineHeightPx), paper.mockupKind === 'green-school' ? 'rgba(98,136,118,0.4)' : 'rgba(92,118,154,0.34)', 'rgba(196,92,92,0.42)', direction, true);

    // Spiral metal rings
    if (paper.mockupKind === 'spiral-desk') {
      const ringCount = 26;
      const startY = 48;
      const stepY = (H - 96) / (ringCount - 1);
      for (let i = 0; i < ringCount; i++) {
        const y = startY + i * stepY;
        // Punched hole
        ctx.fillStyle = '#2d3748';
        ctx.beginPath();
        ctx.ellipse(padX + 20, y, 7, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Metallic wire ring
        const wireGrad = ctx.createLinearGradient(padX - 18, y - 5, padX + 24, y + 5);
        wireGrad.addColorStop(0, '#5a6270');
        wireGrad.addColorStop(0.5, '#d4d8df');
        wireGrad.addColorStop(1, '#3b424d');
        ctx.strokeStyle = wireGrad;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(padX - 18, y - 3);
        ctx.bezierCurveTo(padX - 2, y - 8, padX + 12, y - 6, padX + 22, y - 1);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // Flat Sheet procedural rendering
  ctx.fillStyle = paper.paperTint || '#fcfbf7';
  ctx.fillRect(0, 0, W, H);

  const flatGrid = getFlatPaperLineGrid(paper, lineHeightPx, topOffsetPx);

  switch (paper.flatKind) {
    case 'ruled':
    case 'college-ruled':
    case 'wide-ruled':
      if (flatGrid) {
        drawRuledLinesFromGrid(ctx, flatGrid.lines.map((l) => l.yMid), paper.lineColor, paper.marginLineColor, direction, true);
      }
      break;
    case 'exam':
      // Double header bar + ruled body + vertical margin
      ctx.strokeStyle = paper.marginLineColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      ctx.beginPath();
      ctx.moveTo(36, 76);
      ctx.lineTo(W - 36, 76);
      ctx.stroke();
      if (flatGrid) {
        drawRuledLinesFromGrid(ctx, flatGrid.lines.map((l) => l.yMid), paper.lineColor, paper.marginLineColor, direction, true);
      }
      break;
    case 'cornell': {
      // Cue column + summary bottom band
      const cueX = direction === 'rtl' ? W - 188 : 188;
      const summaryY = H - 150;
      ctx.strokeStyle = paper.lineColor;
      ctx.lineWidth = 1;
      if (flatGrid) {
        for (const ln of flatGrid.lines) {
          ctx.beginPath();
          ctx.moveTo(40, ln.yMid);
          ctx.lineTo(W - 40, ln.yMid);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = paper.marginLineColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cueX, 52);
      ctx.lineTo(cueX, summaryY);
      ctx.moveTo(40, summaryY);
      ctx.lineTo(W - 40, summaryY);
      ctx.stroke();
      break;
    }
    case 'grid': {
      const cell = 28;
      ctx.strokeStyle = paper.lineColor;
      ctx.lineWidth = 0.85;
      for (let x = cell; x < W; x += cell) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
      }
      for (let y = cell; y < H; y += cell) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
      break;
    }
    case 'dotted': {
      const step = 28;
      ctx.fillStyle = paper.lineColor;
      for (let y = step; y < H; y += step) {
        for (let x = step; x < W; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'blank':
    default:
      break;
  }
}

function drawRuledLinesFromGrid(
  ctx: CanvasRenderingContext2D,
  ys: number[],
  lineColor: string,
  marginColor: string,
  direction: 'ltr' | 'rtl',
  showMargin: boolean
): void {
  const W = CANONICAL_PAGE_WIDTH;
  const H = CANONICAL_PAGE_HEIGHT;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.1;
  for (const y of ys) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(W - 32, y);
    ctx.stroke();
  }
  if (showMargin) {
    const mx = direction === 'rtl' ? W - 82 : 82;
    ctx.strokeStyle = marginColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, 28);
    ctx.lineTo(mx, H - 28);
    ctx.stroke();
  }
}

function drawRuledLines(
  ctx: CanvasRenderingContext2D,
  startY: number,
  spacing: number,
  lineColor: string,
  marginColor: string,
  direction: 'ltr' | 'rtl',
  showMargin: boolean
): void {
  const W = CANONICAL_PAGE_WIDTH;
  const H = CANONICAL_PAGE_HEIGHT;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.1;
  for (let y = startY; y < H - 44; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(32, y);
    ctx.lineTo(W - 32, y);
    ctx.stroke();
  }
  if (showMargin) {
    const mx = direction === 'rtl' ? W - 82 : 82;
    ctx.strokeStyle = marginColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, 28);
    ctx.lineTo(mx, H - 28);
    ctx.stroke();
  }
}

export function applyPostPaperEffects(
  ctx: CanvasRenderingContext2D,
  realism: RealismProfile
): void {
  const W = CANONICAL_PAGE_WIDTH;
  const H = CANONICAL_PAGE_HEIGHT;
  const k = Math.max(0.05, Math.min(1, realism.pageEffectIntensity / 100));

  if (realism.paperGrain) {
    const pattern = ctx.createPattern(getGrainPatternCanvas(), 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.35 + k * 0.65;
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  if (realism.shading) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      W * 0.34,
      H * 0.25,
      W * 0.08,
      W * 0.5,
      H * 0.5,
      W * 0.92
    );
    grad.addColorStop(0, `rgba(255,252,240,${0.12 * k})`);
    grad.addColorStop(0.55, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(24,20,16,${0.26 * k})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (realism.cameraBlur) {
    // Soft phone-snapshot glow pass using an offscreen copy
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d')!;
    octx.drawImage(ctx.canvas, 0, 0);
    ctx.save();
    ctx.filter = `blur(${(0.35 + k * 0.85).toFixed(2)}px)`;
    ctx.globalAlpha = 0.48;
    ctx.drawImage(off, 0, 0);
    ctx.restore();
  }
}

export function getMarginBoxPx(
  margins: { top: number; right: number; bottom: number; left: number; mirrorEvenPages: boolean },
  pageIndex: number,
  paper?: PaperConfig
): { top: number; right: number; bottom: number; left: number; width: number; height: number } {
  const isEven = (pageIndex + 1) % 2 === 0;
  let topMm = margins.top;
  let bottomMm = margins.bottom;
  let leftMm = margins.mirrorEvenPages && isEven ? margins.right : margins.left;
  let rightMm = margins.mirrorEvenPages && isEven ? margins.left : margins.right;

  // Enforce safe paper bounds on photographed mockups so text NEVER overflows off the physical page
  if (paper?.category === 'mockup') {
    const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind);
    if (opt?.paperBoundsMm) {
      const flipX = shouldFlipMockupHorizontally(paper, pageIndex);
      // Automatically mirror margins on facing Left pages (even pages) so text clears the spiral on the right
      if (flipX) {
        const tmp = leftMm;
        leftMm = rightMm;
        rightMm = tmp;
      }
      const pbLeft = flipX ? opt.paperBoundsMm.right : opt.paperBoundsMm.left;
      const pbRight = flipX ? opt.paperBoundsMm.left : opt.paperBoundsMm.right;
      topMm = Math.max(topMm, opt.paperBoundsMm.top + 4);
      bottomMm = Math.max(bottomMm, opt.paperBoundsMm.bottom + 5);
      leftMm = Math.max(leftMm, pbLeft + 4);
      rightMm = Math.max(rightMm, pbRight + 4);
    }
  }

  const top = Math.max(20, topMm * MM_TO_PX);
  const right = Math.max(20, rightMm * MM_TO_PX);
  const bottom = Math.max(20, bottomMm * MM_TO_PX);
  const left = Math.max(20, leftMm * MM_TO_PX);
  return {
    top,
    right,
    bottom,
    left,
    width: Math.max(160, CANONICAL_PAGE_WIDTH - left - right),
    height: Math.max(180, CANONICAL_PAGE_HEIGHT - top - bottom),
  };
}

export interface KeepOutRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Returns mirror-aware canonical 840x1188 keep-out rectangles for foreground hand overlays
 * on a given paper & page index so pagination never hides ink beneath fingers.
 */
export function getHandKeepOutRects(
  paper: PaperConfig | undefined,
  pageIndex: number,
  customMockups?: CustomMockup[]
): KeepOutRect[] {
  if (!paper || paper.category !== 'mockup') return [];
  const opt = MOCKUP_PAPER_OPTIONS.find((m) => m.id === paper.mockupKind);
  if (!opt?.handKeepOuts?.length) return [];
  const flipX = shouldFlipMockupHorizontally(paper, pageIndex, customMockups);
  if (!flipX) return opt.handKeepOuts;
  return opt.handKeepOuts.map((r) => ({
    x1: CANONICAL_PAGE_WIDTH - r.x2,
    y1: r.y1,
    x2: CANONICAL_PAGE_WIDTH - r.x1,
    y2: r.y2,
  }));
}

/**
 * Intersects a vertical band [yTop, yBottom] with any hand keep-out rectangles and
 * returns adjusted left/right bounds in canonical page coordinates.
 */
export function applyKeepOutsToSpan(
  left: number,
  rightEdge: number,
  yTop: number,
  yBottom: number,
  keepOuts: KeepOutRect[],
  padPx = 6
): { left: number; rightEdge: number; width: number } {
  let l = left;
  let r = rightEdge;
  const midPage = CANONICAL_PAGE_WIDTH / 2;
  for (const ko of keepOuts) {
    if (yBottom <= ko.y1 || yTop >= ko.y2) continue;
    const koCenter = (ko.x1 + ko.x2) / 2;
    if (koCenter < midPage) {
      l = Math.max(l, ko.x2 + padPx);
    } else {
      r = Math.min(r, ko.x1 - padPx);
    }
  }
  return { left: l, rightEdge: r, width: Math.max(80, r - l) };
}
