import { describe, expect, it } from 'vitest';
import {
  bilinearPoint,
  clampQuadPoint,
  defaultPerspectiveQuad,
  isIdentityQuad,
  mirrorQuadHorizontally,
} from '../quadWarp';

describe('quadWarp helpers', () => {
  it('builds a full identity quad when no paper bounds are provided', () => {
    const q = defaultPerspectiveQuad(null);
    expect(isIdentityQuad(q)).toBe(true);
    expect(q.tl).toEqual({ x: 0, y: 0 });
    expect(q.br).toEqual({ x: 1, y: 1 });
  });

  it('builds a bounded quad matching normalized PaperBounds', () => {
    const q = defaultPerspectiveQuad({ top: 0.1, right: 0.05, bottom: 0.08, left: 0.06 });
    expect(isIdentityQuad(q)).toBe(false);
    expect(q.tl.x).toBeCloseTo(0.06);
    expect(q.tl.y).toBeCloseTo(0.1);
    expect(q.br.x).toBeCloseTo(0.95);
    expect(q.br.y).toBeCloseTo(0.92);
  });

  it('mirrors a quad horizontally and swaps corners properly', () => {
    const q = {
      tl: { x: 0.1, y: 0.05 },
      tr: { x: 0.85, y: 0.08 },
      br: { x: 0.92, y: 0.95 },
      bl: { x: 0.04, y: 0.9 },
    };
    const m = mirrorQuadHorizontally(q);
    expect(m.tl.x).toBeCloseTo(1 - 0.85);
    expect(m.tl.y).toBeCloseTo(0.08);
    expect(m.tr.x).toBeCloseTo(1 - 0.1);
    expect(m.br.x).toBeCloseTo(1 - 0.04);
    expect(m.bl.x).toBeCloseTo(1 - 0.92);
  });

  it('clamps corner coordinates into [0, 1]', () => {
    expect(clampQuadPoint({ x: -0.2, y: 1.5 })).toEqual({ x: 0, y: 1 });
    expect(clampQuadPoint({ x: Number.NaN, y: 0.4 })).toEqual({ x: 0, y: 0.4 });
  });

  it('bilinearly interpolates corner and center points accurately', () => {
    const q = {
      tl: { x: 0.1, y: 0.1 },
      tr: { x: 0.9, y: 0.2 },
      br: { x: 1.0, y: 0.9 },
      bl: { x: 0.0, y: 0.8 },
    };
    const tl = bilinearPoint(q, 0, 0);
    expect(tl.x).toBeCloseTo(q.tl.x);
    expect(tl.y).toBeCloseTo(q.tl.y);
    const tr = bilinearPoint(q, 1, 0);
    expect(tr.x).toBeCloseTo(q.tr.x);
    expect(tr.y).toBeCloseTo(q.tr.y);
    const br = bilinearPoint(q, 1, 1);
    expect(br.x).toBeCloseTo(q.br.x);
    expect(br.y).toBeCloseTo(q.br.y);
    const bl = bilinearPoint(q, 0, 1);
    expect(bl.x).toBeCloseTo(q.bl.x);
    expect(bl.y).toBeCloseTo(q.bl.y);
    const center = bilinearPoint(q, 0.5, 0.5);
    expect(center.x).toBeCloseTo(0.5);
    expect(center.y).toBeCloseTo(0.5);
  });
});
