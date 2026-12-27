export type UILanguage = 'en' | 'ar';
export type ScriptFilter = 'all' | 'latin' | 'arabic';
export type PaperCategory = 'flat' | 'mockup';
export type FlatPaperKind =
  | 'blank'
  | 'ruled'
  | 'wide-ruled'
  | 'college-ruled'
  | 'grid'
  | 'dotted'
  | 'exam'
  | 'cornell';

export type MockupKind = 'spiral-desk' | 'sewn-notebook' | 'green-school' | 'warm-parchment' | 'custom';

export type InspectorTab = 'handwriting' | 'size' | 'paper' | 'realism' | 'margins';
export type MobileTab = 'write' | 'preview' | 'style' | 'export';

export type ArabicHandStyle = 'ruqaa' | 'naskh' | 'casual' | 'nastaliq' | 'display';

export interface GlyphEntry {
  /** Clean monochrome alpha-mask PNG data URL (black ink on transparent background) */
  dataUrl: string;
  /** Advance width relative to em fontSize (e.g. 0.55) */
  advanceRatio: number;
  /** Drawn height relative to em fontSize (e.g. 0.72) */
  heightRatio: number;
  /** Distance from top of glyph image down to baseline as fraction of image height (e.g. 0.85) */
  baselineRatio: number;
  /** Optional user vertical nudge in em units (-0.3..0.3) */
  baselineNudge?: number;
}

export interface GlyphSet {
  /** Map from single character (e.g. 'a', 'A', '5', '.') to 1 or more captured variants */
  glyphs: Record<string, GlyphEntry[]>;
  /** Built-in face family to fall back to for missing/blank glyphs */
  fallbackFamily?: string;
}

export interface PaperBounds {
  /** Normalized 0..1 fractions inside canonical 840x1188 page space */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface QuadPoint {
  /** Normalized 0..1 coordinate inside canonical 840x1188 page space */
  x: number;
  y: number;
}

export interface PerspectiveQuad {
  tl: QuadPoint;
  tr: QuadPoint;
  br: QuadPoint;
  bl: QuadPoint;
}

export interface PhotoLightingProfile {
  /** Mean luminance of the paper surface (0..255) */
  meanLum: number;
  /** Standard deviation / spread of lighting across the paper */
  lumSpread: number;
  /** 0 = bright crisp paper, 1 = very dim/dark photographed paper */
  darkness: number;
  /** Average RGB tint of the paper surface */
  tintR: number;
  tintG: number;
  tintB: number;
  /** Estimated natural softness (0.45..1.1) for matching ink blur to photo focus */
  softness: number;
}

export interface CustomMockup {
  id: string;
  name: string;
  createdAt: number;
  /** Right page image (used as primary when only 1 photo is provided) */
  rightPhotoDataUrl: string;
  /** Optional left page image for a Facing-Page Pair */
  leftPhotoDataUrl?: string;
  /** When false, treats the paper as unlined blank */
  isLined: boolean;
  /** Pre-detected ruled line grid for right page */
  rightLineGrid?: PaperLineGrid | null;
  /** Pre-detected ruled line grid for left page */
  leftLineGrid?: PaperLineGrid | null;
  /** Detected paper sheet interior bounds for ink clipping (0..1 fractions) */
  rightPaperBounds?: PaperBounds | null;
  leftPaperBounds?: PaperBounds | null;
  /** Optional 4-corner perspective warp quads (0..1 normalized) for angled notebook photos */
  rightQuad?: PerspectiveQuad | null;
  leftQuad?: PerspectiveQuad | null;
  /** Detected photo lighting profile for adaptive ink blending */
  rightLighting?: PhotoLightingProfile | null;
  leftLighting?: PhotoLightingProfile | null;
  /** Suggested margins (mm) tuned by the user during preview */
  margins?: Partial<MarginBox>;
  /** Optional swap for single/paired display */
  swapSides?: boolean;
  /** Manual vertical baseline offset tweak in canonical px (-12..12) */
  lineOffsetPx?: number;
  /** Manual line tilt override in degrees (-5..5) */
  lineTiltDeg?: number;
  /** How strongly ink blends/softens into the photo (0.5..1.2, default 1.0) */
  inkBlendStrength?: number;
  /** Whether the photo was auto-cropped to its paper boundary */
  autoCropToPaper?: boolean;
}

export interface HandwritingFace {
  id: string;
  name: string;
  family: string;
  script: 'latin' | 'arabic' | 'both';
  sampleText: string;
  realism: 1 | 2 | 3 | 4 | 5;
  defaultSize: number;
  lineHeightFactor: number;
  /** Optional Arabic script tuning for realistic RTL baseline & pen flow */
  arabicStyle?: ArabicHandStyle;
  /** Extra vertical baseline offset in canonical px (negative lifts above rule to clear descenders) */
  arabicBaselineOffsetPx?: number;
  /** Optional visual size multiplier when auto-fitting Arabic faces to ruled lines */
  arabicSizeScale?: number;
  isCustom?: boolean;
  dataUrl?: string;
  glyphSet?: GlyphSet;
}

export interface InkColor {
  id: string;
  name: string;
  nameAr: string;
  hex: string;
  isPrimary?: boolean;
}

export interface RuledLineGuide {
  /** Y coordinates in canonical 840x1188 space sampled across the page width */
  yLeft: number;
  yMid: number;
  yRight: number;
}

export interface PaperLineGrid {
  /** X positions (in canonical 840px width) where yLeft, yMid, yRight were measured */
  xLeft: number;
  xMid: number;
  xRight: number;
  /** Ordered top-to-bottom physical ruled lines on the page */
  lines: RuledLineGuide[];
  /** Average vertical spacing between consecutive lines in canonical px */
  avgSpacing: number;
  /** Small vertical offset so ink rests naturally on the rule (negative = slightly above) */
  baselineOffsetPx: number;
}

export interface MarginBox {
  top: number; // mm
  right: number; // mm
  bottom: number; // mm
  left: number; // mm
  linkAll: boolean;
  mirrorEvenPages: boolean;
  showHandles: boolean;
}

export interface RealismProfile {
  /** 0 (tidy) -> 1 (loose) master control */
  level: number;
  corrections: boolean;
  baselineJitter: number; // 0..1
  slantJitter: number; // 0..1
  spacingJitter: number; // 0..1
  opacityJitter: number; // 0..1
  scaleJitter: number; // 0..1
  /** 0 (uniform) -> 1 (progressive drift, slant, looseness & ink-flow fade down pages) */
  fatigue?: number;
  paperGrain: boolean;
  shading: boolean;
  cameraBlur: boolean;
  pageEffectIntensity: number; // 0..100
}

export interface TypographyConfig {
  faceId: string;
  /** Optional paired face for the opposite script (Arabic ↔ Latin) on mixed-script notes */
  secondaryFaceId?: string;
  autoSize: boolean;
  fontSize: number; // px on canonical 800x1131 page
  lineHeight: number; // multiplier e.g. 1.32
  letterSpacing: number; // px
  wordSpacing: number; // px
  paragraphSpacing: number; // px
  inkColor: string;
}

export interface PaperConfig {
  category: PaperCategory;
  flatKind: FlatPaperKind;
  mockupKind: MockupKind;
  customPhotoDataUrl?: string;
  customMockupId?: string;
  paperTint: string;
  lineColor: string;
  marginLineColor: string;
  showPageNumber: boolean;
  /** Optional tint fill for table header row (undefined = transparent / matches paper) */
  tableHeaderTint?: string;
  /** Optional tint fill for table body rows (undefined = transparent / matches paper) */
  tableBodyTint?: string;
  /** Optional tint fill for code blocks (undefined = transparent / matches paper) */
  codeBoxTint?: string;
}

export interface LookPreset {
  id: string;
  name: string;
  nameAr: string;
  dotColor: string;
  typography: Partial<TypographyConfig>;
  paper: Partial<PaperConfig>;
  realism: Partial<RealismProfile>;
  margins?: Partial<MarginBox>;
}

export interface Manuscript {
  id: string;
  title: string;
  /** True when the user manually set the title or it was locked from a PDF filename. */
  titleLocked?: boolean;
  content: string;
  direction: 'auto' | 'ltr' | 'rtl';
  updatedAt: number;
  seed: number;
  sourceType?: 'note' | 'pdf';
  sourceFileName?: string;
  lastExportedAt?: number;
  typography: TypographyConfig;
  paper: PaperConfig;
  realism: RealismProfile;
  margins: MarginBox;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  provider?: 'email' | 'google' | 'github' | 'demo';
  /** Linked Supabase auth providers derived from `user.identities` (e.g. `['google']`, `['email']`). */
  providers?: string[];
}

export interface StudioState {
  uiLanguage: UILanguage;
  manuscripts: Manuscript[];
  activeId: string;
  favoriteFaceIds: string[];
  customFaces: HandwritingFace[];
  customMockups: CustomMockup[];
  customLooks: LookPreset[];
  /** Private monochrome alpha-mask PNG data URL for [[signature]] stamps */
  signatureDataUrl?: string;
  activeInspectorTab: InspectorTab;
  activeMobileTab: MobileTab;
  currentPage: number;
  totalPages: number;
  isFullscreenPreview: boolean;
  isDocumentsOpen: boolean;
  isExportOpen: boolean;
  isCustomOpen: boolean;
  customModalTab: 'page' | 'font';
  isSaved: boolean;
  activeLookId: string | null;
  // Undo / Redo for active editor content
  historyPast: string[];
  historyFuture: string[];
  // Auth & Member Feature gating
  user: AuthUser | null;
  authPromptReason: string | null;
}
