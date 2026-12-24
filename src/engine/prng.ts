/**
 * Deterministic seeded PRNG (Mulberry32) so live preview and high-DPI exports
 * share the exact same handwriting imperfections for a given Rewrite Seed.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function detectTextDirection(text: string): 'ltr' | 'rtl' {
  const sample = text.slice(0, 600);
  let arabicCount = 0;
  let latinCount = 0;
  for (let i = 0; i < sample.length; i++) {
    const ch = sample[i];
    if (ARABIC_RE.test(ch)) arabicCount++;
    else if (/[A-Za-z]/.test(ch)) latinCount++;
  }
  return arabicCount > latinCount ? 'rtl' : 'ltr';
}

export function containsArabic(text: string): boolean {
  return ARABIC_RE.test(text);
}

export function countWordsAndChars(text: string): { words: number; chars: number } {
  const chars = text.length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return { words, chars };
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}
