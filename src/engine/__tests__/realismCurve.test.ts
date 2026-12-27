import { describe, expect, it } from 'vitest';
import { computeFatigueSample } from '../realismCurve';

describe('computeFatigueSample', () => {
  it('returns exact identity multipliers when fatigue is zero or undefined', () => {
    const a = computeFatigueSample(0, 3, 6, 0.9, 12345);
    const b = computeFatigueSample(undefined, 2, 4, 0.5, 999);
    for (const s of [a, b]) {
      expect(s.baselineMult).toBe(1);
      expect(s.slantMult).toBe(1);
      expect(s.spacingMult).toBe(1);
      expect(s.scaleMult).toBe(1);
      expect(s.slantBiasRad).toBe(0);
      expect(s.baselineDriftPx).toBe(0);
      expect(s.inkAlphaMult).toBe(1);
      expect(s.progress).toBe(0);
    }
  });

  it('grows progressively down a page and across pages', () => {
    const topP0 = computeFatigueSample(0.8, 0, 5, 0, 42);
    const bottomP0 = computeFatigueSample(0.8, 0, 5, 1, 42);
    const bottomP4 = computeFatigueSample(0.8, 4, 5, 1, 42);

    expect(bottomP0.progress).toBeGreaterThan(topP0.progress);
    expect(bottomP4.progress).toBeGreaterThan(bottomP0.progress);
    expect(bottomP4.baselineMult).toBeGreaterThan(topP0.baselineMult);
    expect(bottomP4.slantMult).toBeGreaterThan(bottomP0.slantMult);
  });

  it('is deterministic for the same Rewrite Seed', () => {
    const first = computeFatigueSample(0.75, 2, 6, 0.65, 77777);
    const second = computeFatigueSample(0.75, 2, 6, 0.65, 77777);
    expect(second).toEqual(first);
  });

  it('stays strictly clamped within readable bounds even at max fatigue', () => {
    const s = computeFatigueSample(2.5, 99, 100, 3.0, 555);
    expect(s.progress).toBeLessThanOrEqual(1);
    expect(s.inkAlphaMult).toBeGreaterThanOrEqual(0.82);
    expect(s.inkAlphaMult).toBeLessThanOrEqual(1);
    expect(Math.abs(s.baselineDriftPx)).toBeLessThanOrEqual(2.2);
    expect(Math.abs(s.slantBiasRad)).toBeLessThanOrEqual(0.025);
  });
});
