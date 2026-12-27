import { describe, expect, it } from 'vitest';
import {
  buildSpreadPairs,
  findSpreadIndexForPage,
  formatSpreadLabel,
} from '../spreadCompositor';

describe('buildSpreadPairs', () => {
  it('orders LTR spreads left-to-right (Page 1 left, Page 2 right)', () => {
    const spreads = buildSpreadPairs(3, 'ltr');
    expect(spreads).toHaveLength(2);
    expect(spreads[0]).toMatchObject({
      spreadIndex: 0,
      leftPageIndex: 0,
      rightPageIndex: 1,
      firstIndex: 0,
      lastIndex: 1,
    });
    expect(spreads[1]).toMatchObject({
      spreadIndex: 1,
      leftPageIndex: 2,
      rightPageIndex: null,
      firstIndex: 2,
      lastIndex: 2,
    });
  });

  it('mirrors RTL spreads naturally (Page 1 right, Page 2 left)', () => {
    const spreads = buildSpreadPairs(4, 'rtl');
    expect(spreads).toHaveLength(2);
    expect(spreads[0]).toMatchObject({
      leftPageIndex: 1,
      rightPageIndex: 0,
      firstIndex: 0,
      lastIndex: 1,
    });
    expect(spreads[1]).toMatchObject({
      leftPageIndex: 3,
      rightPageIndex: 2,
      firstIndex: 2,
      lastIndex: 3,
    });
  });

  it('finds the containing spread index and formats labels cleanly', () => {
    const spreads = buildSpreadPairs(5, 'ltr');
    expect(findSpreadIndexForPage(spreads, 0)).toBe(0);
    expect(findSpreadIndexForPage(spreads, 1)).toBe(0);
    expect(findSpreadIndexForPage(spreads, 3)).toBe(1);
    expect(findSpreadIndexForPage(spreads, 4)).toBe(2);

    expect(formatSpreadLabel(spreads[0])).toBe('1–2');
    expect(formatSpreadLabel(spreads[2])).toBe('5');
  });
});
