import { createSeededRng, hashString } from './prng';

export interface FatigueSample {
  /** Multiplier applied to baseline jitter (1.0 = unchanged, max ~1.85) */
  baselineMult: number;
  /** Multiplier applied to word slant jitter (1.0 = unchanged, max ~1.9) */
  slantMult: number;
  /** Multiplier applied to spacing wobble (1.0 = unchanged, max ~1.65) */
  spacingMult: number;
  /** Multiplier applied to word scale variance (1.0 = unchanged, max ~1.6) */
  scaleMult: number;
  /** Additive slant bias in radians (gentle downward/forward tire drift) */
  slantBiasRad: number;
  /** Additive vertical drift in canonical px */
  baselineDriftPx: number;
  /** Multiplicative ink alpha factor simulating pen-flow fade & refill cycles (0.82..1.0) */
  inkAlphaMult: number;
  /** Combined normalized fatigue progress (0..1) */
  progress: number;
}

const IDENTITY_FATIGUE: FatigueSample = {
  baselineMult: 1,
  slantMult: 1,
  spacingMult: 1,
  scaleMult: 1,
  slantBiasRad: 0,
  baselineDriftPx: 0,
  inkAlphaMult: 1,
  progress: 0,
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Deterministic Writing Fatigue & Pen-Pressure curve.
 *
 * Models how real handwriting gradually loosens across a page (top -> bottom)
 * and across a multi-page Manuscript (page 1 -> page N), including gentle
 * periodic ink-flow fade / "pen refill" cycles.
 *
 * When `fatigueLevel <= 0`, returns exact identity multipliers so existing
 * Looks render byte-identically.
 */
export function computeFatigueSample(
  fatigueLevel: number | undefined,
  pageIndex: number,
  totalPages: number,
  lineProgressY: number,
  seed: number
): FatigueSample {
  const level = clamp01(fatigueLevel ?? 0);
  if (level <= 0) return IDENTITY_FATIGUE;

  const safeTotal = Math.max(1, totalPages);
  const safePageIdx = Math.max(0, Math.min(pageIndex, safeTotal - 1));
  const yProg = clamp01(lineProgressY);

  // Page progression ramps gently and saturates near page 6+
  const pageCurve =
    safeTotal <= 1
      ? 0
      : clamp01((safePageIdx / Math.min(safeTotal - 1, 5)) * 0.65);

  // Within-page fatigue ramps more strongly in the bottom half of the sheet
  const lineCurve = yProg * yProg * 0.55 + yProg * 0.45;

  // Overall progress in [0..1]
  const rawProgress = clamp01(pageCurve * 0.55 + lineCurve * 0.45);
  const eff = rawProgress * level;

  // Deterministic subtle per-seed wobble so shuffling Rewrite Seed shifts refill rhythm
  const rng = createSeededRng((seed ^ hashString(`fatigue_${safePageIdx}`)) >>> 0);
  const phaseOffset = rng() * Math.PI * 2;
  const refillWave = Math.sin(rawProgress * Math.PI * 2.5 + phaseOffset) * 0.5 + 0.5;
  // Slightly dip ink density mid-cycle (pen running dry), then recover cleanly
  const inkAlphaMult = Math.max(
    0.82,
    Math.min(1, 1 - level * (0.04 + 0.1 * rawProgress * refillWave))
  );

  // Gentle vertical drift bias (tends slightly lower as the wrist tires)
  const driftSign = rng() > 0.25 ? 1 : -1;
  const baselineDriftPx = Math.max(-2.2, Math.min(2.2, eff * 1.45 * driftSign));

  // Subtle forward slant drift capped tightly so words never look skewed
  const slantBiasRad = Math.max(-0.025, Math.min(0.025, eff * 0.016));

  return {
    baselineMult: 1 + eff * 0.85,
    slantMult: 1 + eff * 0.9,
    spacingMult: 1 + eff * 0.65,
    scaleMult: 1 + eff * 0.6,
    slantBiasRad,
    baselineDriftPx,
    inkAlphaMult,
    progress: rawProgress,
  };
}
