import { describe, expect, it } from 'vitest';
import {
  applyLineGridAdjustments,
  resolveCustomMockupSide,
  resolvePageLineGrid,
} from '../lineDetector';
import type { CustomMockup, PaperConfig, PaperLineGrid } from '../../types/studio';

function makeGrid(yStart: number, spacing: number, count = 4): PaperLineGrid {
  return {
    xLeft: 40,
    xMid: 420,
    xRight: 800,
    avgSpacing: spacing,
    baselineOffsetPx: 0,
    lines: Array.from({ length: count }, (_, i) => {
      const y = yStart + i * spacing;
      return { yLeft: y, yMid: y, yRight: y };
    }),
  };
}

const baseCustomPaper: PaperConfig = {
  category: 'mockup',
  flatKind: 'ruled',
  mockupKind: 'custom',
  customMockupId: 'mk_pair',
  paperTint: '#ffffff',
  lineColor: '#c0d0e0',
  marginLineColor: '#e0a0a0',
  showPageNumber: false,
};

const rightGrid = makeGrid(100, 40, 5);
const leftGrid = makeGrid(120, 32, 6);

const pairedMockup: CustomMockup = {
  id: 'mk_pair',
  name: 'Notebook Pair',
  createdAt: 1,
  rightPhotoDataUrl: 'data:image/png;base64,right',
  leftPhotoDataUrl: 'data:image/png;base64,left',
  isLined: true,
  rightLineGrid: rightGrid,
  leftLineGrid: leftGrid,
};

describe('resolveCustomMockupSide', () => {
  it('always returns right when there is no left photo', () => {
    expect(resolveCustomMockupSide({ swapSides: false }, 0, 'ltr')).toBe('right');
    expect(resolveCustomMockupSide({ swapSides: false }, 1, 'ltr')).toBe('right');
    expect(resolveCustomMockupSide({ swapSides: true }, 1, 'rtl')).toBe('right');
  });

  it('alternates right/left for LTR and left/right for RTL', () => {
    const pair = { leftPhotoDataUrl: 'left', swapSides: false };
    expect(resolveCustomMockupSide(pair, 0, 'ltr')).toBe('right');
    expect(resolveCustomMockupSide(pair, 1, 'ltr')).toBe('left');
    expect(resolveCustomMockupSide(pair, 0, 'rtl')).toBe('left');
    expect(resolveCustomMockupSide(pair, 1, 'rtl')).toBe('right');
  });

  it('honors swapSides for Facing-Page Pairs', () => {
    const pair = { leftPhotoDataUrl: 'left', swapSides: true };
    expect(resolveCustomMockupSide(pair, 0, 'ltr')).toBe('left');
    expect(resolveCustomMockupSide(pair, 1, 'ltr')).toBe('right');
    expect(resolveCustomMockupSide(pair, 0, 'rtl')).toBe('right');
    expect(resolveCustomMockupSide(pair, 1, 'rtl')).toBe('left');
  });
});

describe('resolvePageLineGrid', () => {
  it('selects distinct right and left grids per page for a Facing-Page Pair override', () => {
    const override = { right: rightGrid, left: leftGrid };
    const p0 = resolvePageLineGrid(baseCustomPaper, [pairedMockup], 0, 'ltr', 32, 60, override);
    const p1 = resolvePageLineGrid(baseCustomPaper, [pairedMockup], 1, 'ltr', 32, 60, override);

    expect(p0?.avgSpacing).toBe(40);
    expect(p1?.avgSpacing).toBe(32);

    const p0Rtl = resolvePageLineGrid(baseCustomPaper, [pairedMockup], 0, 'rtl', 32, 60, override);
    const p1Rtl = resolvePageLineGrid(baseCustomPaper, [pairedMockup], 1, 'rtl', 32, 60, override);
    expect(p0Rtl?.avgSpacing).toBe(32);
    expect(p1Rtl?.avgSpacing).toBe(40);
  });

  it('applies saved lineOffsetPx and lineTiltDeg when resolving without override', () => {
    const tilted: CustomMockup = { ...pairedMockup, lineOffsetPx: 4, lineTiltDeg: 2 };
    const g0 = resolvePageLineGrid(baseCustomPaper, [tilted], 0, 'ltr', 32, 60);
    expect(g0?.baselineOffsetPx).toBe(4);
    expect(g0?.lines[0].yLeft).not.toBe(g0?.lines[0].yRight);
  });

  it('returns null for unlined custom mockups', () => {
    const unlined: CustomMockup = { ...pairedMockup, isLined: false };
    const g = resolvePageLineGrid(baseCustomPaper, [unlined], 0, 'ltr', 32, 60);
    expect(g).toBeNull();
  });

  it('leaves original grid unmutated when applying adjustments', () => {
    const origYLeft = rightGrid.lines[0].yLeft;
    const adjusted = applyLineGridAdjustments(rightGrid, 5, 3);
    expect(rightGrid.lines[0].yLeft).toBe(origYLeft);
    expect(adjusted?.baselineOffsetPx).toBe(5);
  });
});
