import { describe, expect, it } from 'vitest';
import { CANONICAL_PAGE_WIDTH, DEFAULT_PAPER } from '../../data/catalog';
import { applyKeepOutsToSpan, getHandKeepOutRects } from '../paperRenderer';

describe('hand keep-out rectangles', () => {
  it('returns unflipped bottom-left keep-out for green-school page 1 and mirrors it on page 2', () => {
    const paper = { ...DEFAULT_PAPER, category: 'mockup' as const, mockupKind: 'green-school' as const };
    const p0 = getHandKeepOutRects(paper, 0);
    const p1 = getHandKeepOutRects(paper, 1);

    expect(p0).toHaveLength(1);
    expect(p0[0].x1).toBe(0);
    expect(p0[0].x2).toBe(197);

    expect(p1).toHaveLength(1);
    expect(p1[0].x1).toBe(CANONICAL_PAGE_WIDTH - 197);
    expect(p1[0].x2).toBe(CANONICAL_PAGE_WIDTH);
  });

  it('shrinks only the horizontal span of lines vertically overlapping the hand', () => {
    const paper = { ...DEFAULT_PAPER, category: 'mockup' as const, mockupKind: 'green-school' as const };
    const ko = getHandKeepOutRects(paper, 0);

    // Line well above the thumb stays untouched
    const topLine = applyKeepOutsToSpan(92, 744, 200, 232, ko);
    expect(topLine.left).toBe(92);
    expect(topLine.rightEdge).toBe(744);

    // Line overlapping the bottom-left thumb pushes left edge past x2 + padPx (197 + 6 = 203)
    const bottomLine = applyKeepOutsToSpan(92, 744, 960, 995, ko);
    expect(bottomLine.left).toBe(203);
    expect(bottomLine.rightEdge).toBe(744);
  });

  it('returns empty keep-outs for flat paper', () => {
    const flat = { ...DEFAULT_PAPER, category: 'flat' as const, flatKind: 'ruled' as const };
    expect(getHandKeepOutRects(flat, 0)).toEqual([]);
  });
});
