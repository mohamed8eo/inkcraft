import type { PaperBounds, PerspectiveQuad, QuadPoint } from '../types/studio';

/**
 * Build a normalized axis-aligned perspective quad from optional paper bounds
 * (or the full unit page rectangle when bounds are omitted).
 */
export function defaultPerspectiveQuad(bounds?: PaperBounds | null): PerspectiveQuad {
  const left = bounds ? bounds.left : 0;
  const right = bounds ? 1 - bounds.right : 1;
  const top = bounds ? bounds.top : 0;
  const bottom = bounds ? 1 - bounds.bottom : 1;
  return {
    tl: { x: left, y: top },
    tr: { x: right, y: top },
    br: { x: right, y: bottom },
    bl: { x: left, y: bottom },
  };
}

/**
 * Mirror a perspective quad horizontally for alternating even pages
 * on single-photo mirrored notebook mockups.
 */
export function mirrorQuadHorizontally(quad: PerspectiveQuad): PerspectiveQuad {
  return {
    tl: { x: 1 - quad.tr.x, y: quad.tr.y },
    tr: { x: 1 - quad.tl.x, y: quad.tl.y },
    br: { x: 1 - quad.bl.x, y: quad.bl.y },
    bl: { x: 1 - quad.br.x, y: quad.br.y },
  };
}

/**
 * Check whether a quad is effectively the full unit rectangle (no warp needed).
 */
export function isIdentityQuad(quad: PerspectiveQuad | null | undefined, eps = 0.002): boolean {
  if (!quad) return true;
  return (
    Math.abs(quad.tl.x) < eps &&
    Math.abs(quad.tl.y) < eps &&
    Math.abs(quad.tr.x - 1) < eps &&
    Math.abs(quad.tr.y) < eps &&
    Math.abs(quad.br.x - 1) < eps &&
    Math.abs(quad.br.y - 1) < eps &&
    Math.abs(quad.bl.x) < eps &&
    Math.abs(quad.bl.y - 1) < eps
  );
}

/**
 * Clamp a corner handle coordinate cleanly inside [0, 1].
 */
export function clampQuadPoint(pt: QuadPoint): QuadPoint {
  return {
    x: Math.max(0, Math.min(1, Number.isFinite(pt.x) ? pt.x : 0)),
    y: Math.max(0, Math.min(1, Number.isFinite(pt.y) ? pt.y : 0)),
  };
}

/**
 * Bilinearly interpolate a normalized (u, v) coordinate inside [0..1]x[0..1]
 * onto the destination perspective quad.
 */
export function bilinearPoint(quad: PerspectiveQuad, u: number, v: number): QuadPoint {
  const topX = quad.tl.x + (quad.tr.x - quad.tl.x) * u;
  const topY = quad.tl.y + (quad.tr.y - quad.tl.y) * u;
  const botX = quad.bl.x + (quad.br.x - quad.bl.x) * u;
  const botY = quad.bl.y + (quad.br.y - quad.bl.y) * u;
  return {
    x: topX + (botX - topX) * v,
    y: topY + (botY - topY) * v,
  };
}

/**
 * Compute and apply the affine matrix mapping source triangle
 * (sx0, sy0) -> (sx1, sy1) -> (sx2, sy2) onto destination triangle
 * (dx0, dy0) -> (dx1, dy1) -> (dx2, dy2), then draw the clipped source triangle.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number
): void {
  const denom = sx0 * (sy2 - sy1) - sx1 * sy2 + sx2 * sy1 + (sx1 - sx2) * sy0;
  if (Math.abs(denom) < 1e-6) return;

  const m11 = -(sy0 * (dx2 - dx1) - sy1 * dx2 + sy2 * dx1 + (sy1 - sy2) * dx0) / denom;
  const m12 = (sy1 * dy2 + sy0 * (dy1 - dy2) - sy2 * dy1 + (sy2 - sy1) * dy0) / denom;
  const m21 = (sx0 * (dx2 - dx1) - sx1 * dx2 + sx2 * dx1 + (sx1 - sx2) * dx0) / denom;
  const m22 = -(sx1 * dy2 + sx0 * (dy1 - dy2) - sx2 * dy1 + (sx2 - sx1) * dy0) / denom;
  const dx =
    (sx0 * (sy2 * dx1 - sy1 * dx2) +
      sy0 * (sx1 * dx2 - sx2 * dx1) +
      (sx2 * sy1 - sx1 * sy2) * dx0) /
    denom;
  const dy =
    (sx0 * (sy2 * dy1 - sy1 * dy2) +
      sy0 * (sx1 * dy2 - sx2 * dy1) +
      (sx2 * sy1 - sx1 * sy2) * dy0) /
    denom;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(dx0, dy0);
  ctx.lineTo(dx1, dy1);
  ctx.lineTo(dx2, dy2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(m11, m12, m21, m22, dx, dy);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
}

/**
 * Warp a source offscreen ink canvas onto a normalized 4-corner perspective quad
 * using Canvas 2D triangle mesh subdivision. Preserves caller's globalCompositeOperation,
 * alpha, and filter settings so multiply blending & optical softness stay intact.
 */
export function drawWarpedImageToQuad(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  quad: PerspectiveQuad,
  destW: number,
  destH: number,
  subdivisions = 14
): void {
  const cols = Math.max(4, subdivisions);
  const rows = Math.max(4, subdivisions);
  const sw = src.width;
  const sh = src.height;

  for (let r = 0; r < rows; r++) {
    const v0 = r / rows;
    const v1 = (r + 1) / rows;
    const sy0 = v0 * sh;
    const sy1 = v1 * sh;

    for (let c = 0; c < cols; c++) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const sx0 = u0 * sw;
      const sx1 = u1 * sw;

      const p00 = bilinearPoint(quad, u0, v0);
      const p10 = bilinearPoint(quad, u1, v0);
      const p11 = bilinearPoint(quad, u1, v1);
      const p01 = bilinearPoint(quad, u0, v1);

      const x00 = p00.x * destW;
      const y00 = p00.y * destH;
      const x10 = p10.x * destW;
      const y10 = p10.y * destH;
      const x11 = p11.x * destW;
      const y11 = p11.y * destH;
      const x01 = p01.x * destW;
      const y01 = p01.y * destH;

      drawTexturedTriangle(ctx, src, sx0, sy0, sx1, sy0, sx1, sy1, x00, y00, x10, y10, x11, y11);
      drawTexturedTriangle(ctx, src, sx0, sy0, sx1, sy1, sx0, sy1, x00, y00, x11, y11, x01, y01);
    }
  }
}
