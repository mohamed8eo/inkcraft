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

export interface HandwritingFace {
  id: string;
  name: string;
  family: string;
  script: 'latin' | 'arabic' | 'both';
  sampleText: string;
  realism: 1 | 2 | 3 | 4 | 5;
  defaultSize: number;
  lineHeightFactor: number;
  isCustom?: boolean;
  dataUrl?: string;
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
  paperGrain: boolean;
  shading: boolean;
  cameraBlur: boolean;
  pageEffectIntensity: number; // 0..100
}

export interface TypographyConfig {
  faceId: string;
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
  paperTint: string;
  lineColor: string;
  marginLineColor: string;
  showPageNumber: boolean;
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
}

export interface StudioState {
  uiLanguage: UILanguage;
  manuscripts: Manuscript[];
  activeId: string;
  favoriteFaceIds: string[];
  customFaces: HandwritingFace[];
  customLooks: LookPreset[];
  activeInspectorTab: InspectorTab;
  activeMobileTab: MobileTab;
  currentPage: number;
  totalPages: number;
  isFullscreenPreview: boolean;
  isDocumentsOpen: boolean;
  isExportOpen: boolean;
  isSaved: boolean;
  activeLookId: string | null;
  // Undo / Redo for active editor content
  historyPast: string[];
  historyFuture: string[];
  // Auth & Member Feature gating
  user: AuthUser | null;
  authPromptReason: string | null;
}
