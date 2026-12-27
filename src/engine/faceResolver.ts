import type { HandwritingFace } from '../types/studio';
import { containsArabic } from './prng';

export interface ResolvedWordFace {
  face: HandwritingFace;
  isArabic: boolean;
  /** True when the secondary paired face was chosen for this word */
  isSecondary: boolean;
  /** Visual font-size multiplier harmonizing mixed Arabic & Latin baselines */
  sizeScale: number;
  /** Extra vertical baseline nudge in canonical px */
  baselineOffsetPx: number;
}

/**
 * Look up the configured secondary paired face by ID, ignoring missing IDs
 * or duplicates matching the primary face.
 */
export function findSecondaryFace(
  primaryFace: HandwritingFace,
  secondaryFaceId: string | undefined,
  allFaces: HandwritingFace[]
): HandwritingFace | undefined {
  if (!secondaryFaceId || secondaryFaceId === primaryFace.id) return undefined;
  return allFaces.find((f) => f.id === secondaryFaceId);
}

/**
 * Pure script-aware face resolver for bilingual English + Arabic Manuscripts.
 *
 * - If a word contains Arabic characters and the primary face is Latin-only
 *   (or a paired Arabic secondary face is configured), selects the Arabic face.
 * - If a word is Latin/digits on an Arabic primary face and a paired Latin
 *   secondary face is configured, selects the Latin face.
 * - Applies gentle visual size & baseline harmonization when switching scripts
 *   so inline mixed-script tokens sit cleanly on the same ruled line.
 */
export function resolveWordFace(
  wordText: string,
  primaryFace: HandwritingFace,
  secondaryFace: HandwritingFace | undefined,
  isCode = false
): ResolvedWordFace {
  const isArabic = !isCode && containsArabic(wordText);
  if (isCode || !secondaryFace) {
    return {
      face: primaryFace,
      isArabic,
      isSecondary: false,
      sizeScale: 1,
      baselineOffsetPx: 0,
    };
  }

  const primarySupportsArabic = primaryFace.script === 'arabic' || primaryFace.script === 'both';
  const primarySupportsLatin = primaryFace.script === 'latin' || primaryFace.script === 'both';
  const secondarySupportsArabic =
    secondaryFace.script === 'arabic' || secondaryFace.script === 'both';
  const secondarySupportsLatin =
    secondaryFace.script === 'latin' || secondaryFace.script === 'both';

  // Choose secondary face when the word matches its target script better than primary
  const useSecondaryForArabic =
    isArabic &&
    secondarySupportsArabic &&
    (!primarySupportsArabic || secondaryFace.script === 'arabic');

  const hasLatinLetters = /[A-Za-z]/.test(wordText);
  const useSecondaryForLatin =
    !isArabic &&
    hasLatinLetters &&
    secondarySupportsLatin &&
    (!primarySupportsLatin || (primaryFace.script === 'arabic' && secondaryFace.script !== 'arabic'));

  const useSecondary = useSecondaryForArabic || useSecondaryForLatin;
  if (!useSecondary) {
    return {
      face: primaryFace,
      isArabic,
      isSecondary: false,
      sizeScale: 1,
      baselineOffsetPx: 0,
    };
  }

  // Harmonize optical size & baseline across Arabic ↔ Latin pairings
  let sizeScale = 1;
  let baselineOffsetPx = 0;

  if (useSecondaryForArabic) {
    sizeScale = secondaryFace.arabicSizeScale ?? 1.06;
    baselineOffsetPx = secondaryFace.arabicBaselineOffsetPx ?? -1.5;
  } else if (useSecondaryForLatin) {
    // Latin glyphs next to larger Arabic faces look cleaner slightly toned down
    sizeScale = Math.max(0.84, Math.min(1.05, 0.94));
    baselineOffsetPx = 0;
  }

  return {
    face: secondaryFace,
    isArabic,
    isSecondary: true,
    sizeScale,
    baselineOffsetPx,
  };
}
