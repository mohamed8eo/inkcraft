import { describe, expect, it } from 'vitest';
import { findSecondaryFace, resolveWordFace } from '../faceResolver';
import type { HandwritingFace } from '../../types/studio';

const latinFace: HandwritingFace = {
  id: 'caveat',
  name: 'Caveat',
  family: "'Caveat', cursive",
  script: 'latin',
  sampleText: 'Hello',
  realism: 5,
  defaultSize: 30,
  lineHeightFactor: 1.3,
};

const arabicFace: HandwritingFace = {
  id: 'aref-ruqaa',
  name: 'Aref Ruqaa',
  family: "'Aref Ruqaa', serif",
  script: 'arabic',
  sampleText: 'مرحبا',
  realism: 5,
  defaultSize: 30,
  lineHeightFactor: 1.5,
  arabicStyle: 'ruqaa',
  arabicSizeScale: 1.08,
  arabicBaselineOffsetPx: -2,
};

describe('findSecondaryFace', () => {
  it('returns undefined when unset, missing, or matching the primary face', () => {
    expect(findSecondaryFace(latinFace, undefined, [latinFace, arabicFace])).toBeUndefined();
    expect(findSecondaryFace(latinFace, 'missing', [latinFace, arabicFace])).toBeUndefined();
    expect(findSecondaryFace(latinFace, 'caveat', [latinFace, arabicFace])).toBeUndefined();
  });

  it('finds a valid paired face by id', () => {
    expect(findSecondaryFace(latinFace, 'aref-ruqaa', [latinFace, arabicFace])).toBe(arabicFace);
  });
});

describe('resolveWordFace', () => {
  it('uses primary face when no secondary face is paired', () => {
    const res = resolveWordFace('شبكات', latinFace, undefined);
    expect(res.face).toBe(latinFace);
    expect(res.isArabic).toBe(true);
    expect(res.isSecondary).toBe(false);
    expect(res.sizeScale).toBe(1);
  });

  it('switches to paired Arabic face for Arabic words on a Latin primary', () => {
    const res = resolveWordFace('الشبكة', latinFace, arabicFace);
    expect(res.face).toBe(arabicFace);
    expect(res.isArabic).toBe(true);
    expect(res.isSecondary).toBe(true);
    expect(res.sizeScale).toBe(1.08);
    expect(res.baselineOffsetPx).toBe(-2);
  });

  it('switches to paired Latin face for English words on an Arabic primary', () => {
    const res = resolveWordFace('TCP/IP', arabicFace, latinFace);
    expect(res.face).toBe(latinFace);
    expect(res.isArabic).toBe(false);
    expect(res.isSecondary).toBe(true);
    expect(res.sizeScale).toBeLessThan(1);
  });

  it('keeps code spans on primary resolution without Arabic switching', () => {
    const res = resolveWordFace('مرحبا', latinFace, arabicFace, true);
    expect(res.face).toBe(latinFace);
    expect(res.isArabic).toBe(false);
    expect(res.isSecondary).toBe(false);
  });
});
