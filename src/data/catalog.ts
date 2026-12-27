import type {
  FlatPaperKind,
  HandwritingFace,
  InkColor,
  LookPreset,
  MarginBox,
  MockupKind,
  PaperConfig,
  RealismProfile,
  TypographyConfig,
} from '../types/studio';

export const CANONICAL_PAGE_WIDTH = 840;
export const CANONICAL_PAGE_HEIGHT = 1188; // A4 ratio (~1 : 1.4142)
export const MM_TO_PX = CANONICAL_PAGE_WIDTH / 210; // 4 px/mm

export const HANDWRITING_FACES: HandwritingFace[] = [
  // Top 3 most realistic English handwriting faces (starred by default; Caveat is default)
  {
    id: 'caveat',
    name: 'Caveat',
    family: "'Caveat', cursive",
    script: 'latin',
    sampleText: 'Quick neat notes',
    realism: 5,
    defaultSize: 33,
    lineHeightFactor: 1.24,
  },
  {
    id: 'kalam',
    name: 'Kalam',
    family: "'Kalam', cursive",
    script: 'latin',
    sampleText: 'Lecture summary',
    realism: 5,
    defaultSize: 27,
    lineHeightFactor: 1.38,
  },
  {
    id: 'reenie-beanie',
    name: 'Reenie Beanie',
    family: "'Reenie Beanie', cursive",
    script: 'latin',
    sampleText: '1. Define data',
    realism: 5,
    defaultSize: 38,
    lineHeightFactor: 1.15,
  },
  // Top 3 most realistic Arabic handwriting faces (starred by default; Aref Ruqaa is Arabic default)
  {
    id: 'aref-ruqaa',
    name: 'Aref Ruqaa',
    family: "'Aref Ruqaa', serif",
    script: 'arabic',
    sampleText: 'ملاحظاتي اليومية',
    realism: 5,
    defaultSize: 31,
    lineHeightFactor: 1.55,
    arabicStyle: 'ruqaa',
    arabicBaselineOffsetPx: -4,
    arabicSizeScale: 1.02,
  },
  {
    id: 'playpen-sans-arabic',
    name: 'Playpen Arabic',
    family: "'Playpen Sans Arabic', cursive",
    script: 'both',
    sampleText: 'ملاحظات مرتّبة',
    realism: 5,
    defaultSize: 25,
    lineHeightFactor: 1.52,
    arabicStyle: 'casual',
    arabicBaselineOffsetPx: -2,
    arabicSizeScale: 0.92,
  },
  {
    id: 'gulzar',
    name: 'Gulzar',
    family: "'Gulzar', serif",
    script: 'arabic',
    sampleText: 'خط عربي أنيق',
    realism: 5,
    defaultSize: 28,
    lineHeightFactor: 1.9,
    arabicStyle: 'nastaliq',
    arabicBaselineOffsetPx: -5,
    arabicSizeScale: 0.88,
  },
  // Additional Latin faces
  {
    id: 'nothing-you-could-do',
    name: 'Nothing You Could Do',
    family: "'Nothing You Could Do', cursive",
    script: 'latin',
    sampleText: 'Morning journal',
    realism: 5,
    defaultSize: 26,
    lineHeightFactor: 1.45,
  },
  {
    id: 'patrick-hand',
    name: 'Patrick Hand',
    family: "'Patrick Hand', cursive",
    script: 'latin',
    sampleText: 'Exam answer sheet',
    realism: 4,
    defaultSize: 29,
    lineHeightFactor: 1.3,
  },
  {
    id: 'indie-flower',
    name: 'Indie Flower',
    family: "'Indie Flower', cursive",
    script: 'latin',
    sampleText: 'Study flashcards',
    realism: 4,
    defaultSize: 27,
    lineHeightFactor: 1.4,
  },
  {
    id: 'shadows-into-light',
    name: 'Shadows Into Light',
    family: "'Shadows Into Light', cursive",
    script: 'latin',
    sampleText: 'Key takeaways',
    realism: 4,
    defaultSize: 29,
    lineHeightFactor: 1.36,
  },
  {
    id: 'architects-daughter',
    name: 'Architects Daughter',
    family: "'Architects Daughter', cursive",
    script: 'latin',
    sampleText: 'Drafting notes',
    realism: 4,
    defaultSize: 24,
    lineHeightFactor: 1.42,
  },
  {
    id: 'homemade-apple',
    name: 'Homemade Apple',
    family: "'Homemade Apple', cursive",
    script: 'latin',
    sampleText: 'Letter to self',
    realism: 5,
    defaultSize: 22,
    lineHeightFactor: 1.85,
  },
  {
    id: 'sue-ellen-francisco',
    name: 'Sue Ellen',
    family: "'Sue Ellen Francisco', cursive",
    script: 'latin',
    sampleText: 'Tall margin notes',
    realism: 4,
    defaultSize: 34,
    lineHeightFactor: 1.25,
  },
  {
    id: 'gloria-hallelujah',
    name: 'Gloria Hallelujah',
    family: "'Gloria Hallelujah', cursive",
    script: 'latin',
    sampleText: 'Playful marker',
    realism: 4,
    defaultSize: 23,
    lineHeightFactor: 1.55,
  },
  // Additional Arabic faces (authentic handwritten & calligraphic monochrome fonts)
  {
    id: 'harmattan',
    name: 'Harmattan',
    family: "'Harmattan', sans-serif",
    script: 'arabic',
    sampleText: 'دفتر المحاضرات',
    realism: 5,
    defaultSize: 30,
    lineHeightFactor: 1.48,
    arabicStyle: 'naskh',
    arabicBaselineOffsetPx: -3,
    arabicSizeScale: 1.0,
  },
  {
    id: 'lateef',
    name: 'Lateef',
    family: "'Lateef', serif",
    script: 'arabic',
    sampleText: 'خط يد سلس',
    realism: 5,
    defaultSize: 34,
    lineHeightFactor: 1.38,
    arabicStyle: 'naskh',
    arabicBaselineOffsetPx: -4,
    arabicSizeScale: 1.08,
  },
  {
    id: 'katibeh',
    name: 'Katibeh',
    family: "'Katibeh', serif",
    script: 'arabic',
    sampleText: 'كتابة أدبية',
    realism: 4,
    defaultSize: 32,
    lineHeightFactor: 1.45,
    arabicStyle: 'ruqaa',
    arabicBaselineOffsetPx: -3,
    arabicSizeScale: 1.04,
  },
  {
    id: 'scheherazade-new',
    name: 'Scheherazade',
    family: "'Scheherazade New', serif",
    script: 'arabic',
    sampleText: 'ملاحظات واضحة',
    realism: 4,
    defaultSize: 29,
    lineHeightFactor: 1.62,
    arabicStyle: 'naskh',
    arabicBaselineOffsetPx: -3,
    arabicSizeScale: 0.96,
  },
  {
    id: 'el-messiri',
    name: 'El Messiri',
    family: "'El Messiri', sans-serif",
    script: 'arabic',
    sampleText: 'عناوين أنيقة',
    realism: 4,
    defaultSize: 25,
    lineHeightFactor: 1.5,
    arabicStyle: 'casual',
    arabicBaselineOffsetPx: -2,
    arabicSizeScale: 0.92,
  },
  {
    id: 'rakkas',
    name: 'Rakkas',
    family: "'Rakkas', serif",
    script: 'arabic',
    sampleText: 'خط ديواني حيوي',
    realism: 4,
    defaultSize: 28,
    lineHeightFactor: 1.52,
    arabicStyle: 'display',
    arabicBaselineOffsetPx: -3,
    arabicSizeScale: 0.98,
  },
  {
    id: 'marhey',
    name: 'Marhey',
    family: "'Marhey', cursive",
    script: 'both',
    sampleText: 'ملخص المحاضرة',
    realism: 4,
    defaultSize: 26,
    lineHeightFactor: 1.48,
    arabicStyle: 'casual',
    arabicBaselineOffsetPx: -2,
    arabicSizeScale: 0.92,
  },
  {
    id: 'amiri',
    name: 'Amiri Ink',
    family: "'Amiri', serif",
    script: 'arabic',
    sampleText: 'ورقة الإجابة',
    realism: 4,
    defaultSize: 27,
    lineHeightFactor: 1.55,
    arabicStyle: 'naskh',
    arabicBaselineOffsetPx: -3,
    arabicSizeScale: 0.95,
  },
];

export const INK_COLORS: InkColor[] = [
  { id: 'graphite-black', name: 'Black', nameAr: 'أسود', hex: '#1e2026', isPrimary: true },
  { id: 'bic-blue', name: 'Blue', nameAr: 'أزرق', hex: '#193b8f', isPrimary: true },
  { id: 'crimson-red', name: 'Red', nameAr: 'أحمر', hex: '#8e222e', isPrimary: true },
  { id: 'forest-green', name: 'Green', nameAr: 'أخضر', hex: '#1e5b3f', isPrimary: true },
  { id: 'royal-purple', name: 'Purple', nameAr: 'بنفسجي', hex: '#4b2f87', isPrimary: true },
  // Extended palette
  { id: 'midnight', name: 'Midnight', nameAr: 'كحلي داكن', hex: '#0f172a' },
  { id: 'cobalt', name: 'Cobalt', nameAr: 'كوبالت', hex: '#1d4ed8' },
  { id: 'ballpoint-sky', name: 'Ballpoint', nameAr: 'أزرق فاتح', hex: '#2563eb' },
  { id: 'teal-ink', name: 'Teal', nameAr: 'تركواز داكن', hex: '#0f766e' },
  { id: 'emerald', name: 'Emerald', nameAr: 'زمردي', hex: '#047857' },
  { id: 'olive', name: 'Olive', nameAr: 'زيتوني', hex: '#4d5d24' },
  { id: 'sepia', name: 'Sepia', nameAr: 'بني قديم', hex: '#5c3a21' },
  { id: 'espresso', name: 'Espresso', nameAr: 'إسبريسو', hex: '#3e2723' },
  { id: 'burgundy', name: 'Burgundy', nameAr: 'عنابي', hex: '#6e1b2c' },
  { id: 'plum', name: 'Plum', nameAr: 'برقوقي', hex: '#6b21a8' },
  { id: 'slate-pencil', name: 'Pencil HB', nameAr: 'قلم رصاص', hex: '#4b5563' },
  { id: 'soft-pencil', name: 'Pencil 2H', nameAr: 'رصاص خفيف', hex: '#6b7280' },
  { id: 'charcoal', name: 'Charcoal', nameAr: 'فحمي', hex: '#2d3138' },
  { id: 'indigo', name: 'Indigo', nameAr: 'نيلي', hex: '#3730a3' },
  { id: 'rose-ink', name: 'Rose', nameAr: 'وردي داكن', hex: '#be123c' },
];

export const FLAT_PAPER_OPTIONS: Array<{
  id: FlatPaperKind;
  name: string;
  nameAr: string;
  tint: string;
  lineColor: string;
  marginLineColor: string;
}> = [
  { id: 'ruled', name: 'Ruled Sheet', nameAr: 'مسطّرة', tint: '#fcfbf7', lineColor: '#b7c9de', marginLineColor: '#dc8d8d' },
  { id: 'college-ruled', name: 'College Ruled', nameAr: 'تسطير جامعي', tint: '#fefefe', lineColor: '#c3d2e6', marginLineColor: '#e09898' },
  { id: 'wide-ruled', name: 'Wide Ruled', nameAr: 'تسطير واسع', tint: '#fcfaf3', lineColor: '#b6c9e0', marginLineColor: '#dc8d8d' },
  { id: 'exam', name: 'Exam Sheet', nameAr: 'ورقة امتحان', tint: '#fbfbf8', lineColor: '#c7ccd4', marginLineColor: '#cb6d6d' },
  { id: 'cornell', name: 'Cornell Notes', nameAr: 'ملاحظات كورنيل', tint: '#fdfcf8', lineColor: '#c3d0e0', marginLineColor: '#d97878' },
  { id: 'grid', name: 'Graph Grid', nameAr: 'مربعات', tint: '#fbfcf9', lineColor: '#c9d7d4', marginLineColor: '#9eb9b3' },
  { id: 'dotted', name: 'Dot Grid', nameAr: 'نقطي', tint: '#faf8f2', lineColor: '#bdb8a8', marginLineColor: '#d4c9b2' },
  { id: 'blank', name: 'Clean Blank', nameAr: 'بيضاء سادة', tint: '#fefefe', lineColor: '#e5e7eb', marginLineColor: '#e5e7eb' },
];

export const MOCKUP_PAPER_OPTIONS: Array<{
  id: MockupKind;
  name: string;
  nameAr: string;
  tint: string;
  deskBg: string;
  imageUrl?: string;
  /** Transparent PNG containing only the human hand/fingers so they render ABOVE the ink */
  handOverlayUrl?: string;
  /** Alternate right/left facing notebook pages on even pages by mirroring horizontally (spiral moves Left↔Right, hand stays natural from below) */
  alternateHandByPage?: boolean;
  recommendedMargins?: { top: number; right: number; bottom: number; left: number };
  /** Exact measured physical paper edges in mm (0..210 wide, 0..297 tall) so text never spills onto the desk/fabric */
  paperBoundsMm?: { top: number; right: number; bottom: number; left: number };
  /**
   * Canonical 840x1188 pixel rectangles (pre-flip) covered by foreground hand/fingers.
   * Lines and blocks overlapping these bands wrap or shrink so the hand never hides text.
   */
  handKeepOuts?: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}> = [
  {
    id: 'spiral-desk',
    name: 'Spiral + Hand',
    nameAr: 'دفتر سلك بيد',
    tint: '#edeae0',
    deskBg: '#2e3a4a',
    imageUrl: '/mockups/spiral-hand.jpg',
    handOverlayUrl: '/mockups/spiral-hand-fg.png',
    alternateHandByPage: true,
    recommendedMargins: { top: 40, right: 26, bottom: 38, left: 34 },
    paperBoundsMm: { top: 34, right: 21, bottom: 34, left: 26 },
    handKeepOuts: [{ x1: 688, y1: 718, x2: 840, y2: 1188 }],
  },
  {
    id: 'sewn-notebook',
    name: 'Sewn on Desk',
    nameAr: 'دفتر على مكتب',
    tint: '#e9e4d7',
    deskBg: '#6e5239',
    imageUrl: '/mockups/sewn-desk.jpg',
    alternateHandByPage: true,
    recommendedMargins: { top: 32, right: 22, bottom: 30, left: 25 },
    paperBoundsMm: { top: 28, right: 16, bottom: 26, left: 17 },
  },
  {
    id: 'green-school',
    name: 'School Pad + Hand',
    nameAr: 'كراسة بيد',
    tint: '#e5ebe6',
    deskBg: '#2f4538',
    imageUrl: '/mockups/green-pad.jpg',
    handOverlayUrl: '/mockups/green-pad-fg.png',
    alternateHandByPage: true,
    recommendedMargins: { top: 43, right: 29, bottom: 44, left: 28 },
    paperBoundsMm: { top: 38, right: 24, bottom: 40, left: 23 },
    handKeepOuts: [{ x1: 0, y1: 938, x2: 197, y2: 1188 }],
  },
  {
    id: 'warm-parchment',
    name: 'Warm Cream Pad',
    nameAr: 'ورق كريمي دافئ',
    tint: '#f2e8d2',
    deskBg: '#574636',
    recommendedMargins: { top: 24, right: 20, bottom: 22, left: 24 },
  },
];

export const DEFAULT_TYPOGRAPHY: TypographyConfig = {
  faceId: 'caveat',
  autoSize: true,
  fontSize: 33,
  lineHeight: 1.24,
  letterSpacing: 0,
  wordSpacing: 0,
  paragraphSpacing: 8,
  inkColor: '#193b8f',
};

export const DEFAULT_PAPER: PaperConfig = {
  category: 'mockup',
  flatKind: 'ruled',
  mockupKind: 'spiral-desk',
  paperTint: '#edeae0',
  lineColor: '#b7c9de',
  marginLineColor: '#dc8d8d',
  showPageNumber: false,
};

export const DEFAULT_REALISM: RealismProfile = {
  level: 0.45,
  corrections: false,
  baselineJitter: 0.36,
  slantJitter: 0.3,
  spacingJitter: 0.28,
  opacityJitter: 0.3,
  scaleJitter: 0.18,
  paperGrain: true,
  shading: false,
  cameraBlur: false,
  pageEffectIntensity: 24,
};

/** Tuned realism profile for connected Arabic handwriting (softer slant, tighter baseline drift, smooth ink flow) */
export const ARABIC_DEFAULT_REALISM: RealismProfile = {
  level: 0.38,
  corrections: false,
  baselineJitter: 0.22,
  slantJitter: 0.14,
  spacingJitter: 0.18,
  opacityJitter: 0.26,
  scaleJitter: 0.12,
  paperGrain: true,
  shading: false,
  cameraBlur: false,
  pageEffectIntensity: 24,
};

export const DEFAULT_MARGINS: MarginBox = {
  top: 40,
  right: 26,
  bottom: 38,
  left: 34,
  linkAll: false,
  mirrorEvenPages: false,
  showHandles: false,
};

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: 'school-notebook',
    name: 'School notebook',
    nameAr: 'دفتر مدرسي',
    dotColor: '#193b8f',
    typography: { faceId: 'caveat', inkColor: '#1e2026', autoSize: true },
    paper: { category: 'mockup', mockupKind: 'spiral-desk', flatKind: 'ruled', paperTint: '#edeae0', showPageNumber: false },
    realism: { level: 0.48, paperGrain: true, shading: false, cameraBlur: false, corrections: false },
    margins: { top: 40, left: 34, right: 26, bottom: 38 },
  },
  {
    id: 'exam-sheet',
    name: 'Exam sheet',
    nameAr: 'ورقة امتحان',
    dotColor: '#2347a8',
    typography: { faceId: 'kalam', inkColor: '#1e2026', autoSize: true },
    paper: { category: 'flat', flatKind: 'exam', paperTint: '#fbfbf8', lineColor: '#c7ccd4', marginLineColor: '#cb6d6d' },
    realism: { level: 0.28, paperGrain: true, shading: false, cameraBlur: false, corrections: false },
    margins: { top: 24, left: 26, right: 16, bottom: 18 },
  },
  {
    id: 'neat-notes',
    name: 'Neat notes',
    nameAr: 'ملاحظات مرتّبة',
    dotColor: '#1e2026',
    typography: { faceId: 'patrick-hand', inkColor: '#1e2026', autoSize: true },
    paper: { category: 'flat', flatKind: 'cornell', paperTint: '#fdfcf8', lineColor: '#c3d0e0', marginLineColor: '#d97878' },
    realism: { level: 0.16, paperGrain: false, shading: false, cameraBlur: false, corrections: false },
    margins: { top: 22, left: 32, right: 16, bottom: 18 },
  },
  {
    id: 'quick-writing',
    name: 'Quick writing',
    nameAr: 'كتابة سريعة',
    dotColor: '#1e2026',
    typography: { faceId: 'reenie-beanie', inkColor: '#0f172a', autoSize: true },
    paper: { category: 'mockup', mockupKind: 'sewn-notebook', paperTint: '#e9e4d7' },
    realism: { level: 0.72, paperGrain: true, shading: true, cameraBlur: true, corrections: true, pageEffectIntensity: 32 },
    margins: { top: 24, left: 24, right: 16, bottom: 18 },
  },
  // Curated Arabic handwriting presets
  {
    id: 'arabic-ruqaa-notebook',
    name: 'Ruqaa Notebook',
    nameAr: 'دفتر رقعة',
    dotColor: '#193b8f',
    typography: { faceId: 'aref-ruqaa', inkColor: '#193b8f', autoSize: true, lineHeight: 1.55 },
    paper: { category: 'mockup', mockupKind: 'spiral-desk', flatKind: 'ruled', paperTint: '#edeae0', showPageNumber: false },
    realism: { ...ARABIC_DEFAULT_REALISM, level: 0.42 },
    margins: { top: 40, left: 26, right: 34, bottom: 38 },
  },
  {
    id: 'arabic-daily-notes',
    name: 'Daily Arabic',
    nameAr: 'ملاحظات يومية',
    dotColor: '#1e2026',
    typography: { faceId: 'playpen-sans-arabic', inkColor: '#1e2026', autoSize: true, lineHeight: 1.52 },
    paper: { category: 'mockup', mockupKind: 'sewn-notebook', paperTint: '#e9e4d7', showPageNumber: false },
    realism: { ...ARABIC_DEFAULT_REALISM, level: 0.36 },
    margins: { top: 32, left: 22, right: 25, bottom: 30 },
  },
  {
    id: 'arabic-quick-notes',
    name: 'Quick Arabic',
    nameAr: 'كتابة سريعة عربي',
    dotColor: '#0f172a',
    typography: { faceId: 'harmattan', inkColor: '#0f172a', autoSize: true, lineHeight: 1.48 },
    paper: { category: 'mockup', mockupKind: 'green-school', paperTint: '#e5ebe6', showPageNumber: false },
    realism: { ...ARABIC_DEFAULT_REALISM, level: 0.52, shading: true, pageEffectIntensity: 26 },
    margins: { top: 43, left: 29, right: 28, bottom: 44 },
  },
];

export const SAMPLE_MARKDOWN = `# Data Communication Notes

1. Define data communication and explain its four fundamental characteristics.

Data communication is the exchange of data between two or more devices through a transmission medium, such as **copper cable**, **optical fiber**, or ==radio waves==.

> A basic system includes a *sender*, *receiver*, *message*, *transmission medium*, and *protocol*.

## Key Characteristics

- **Delivery**: Data must reach the correct destination or intended device.
- **Accuracy**: Data should arrive without errors, loss, or unintended alteration.
- **Timeliness**: ==Excessive delay== makes real-time information unsuitable for calls.
- **Jitter**: Variation in packet arrival time; buffering reduces its effects.

## Study Checklist

- [x] Review OSI vs TCP/IP layers
- [x] Compare LAN, MAN, and WAN
- [ ] Practice subnetting questions

| Network | Scope | Example |
| --- | --- | --- |
| PAN | Few meters | Bluetooth headset |
| LAN | One building | Campus Wi-Fi |
| WAN | Global | The Internet |

---

*Tip: Switch to an Arabic font like **Aref Ruqaa** or **Playpen Arabic** to write RTL notes too!*
`;

export const SAMPLE_MARKDOWN_AR = `# ملخص شبكات الحاسوب

مقدمة سريعة عن **تراسل البيانات** وأهم خصائصها الأساسية في الأنظمة الحديثة:

> يتكون نظام الاتصال من: *المرسل*، *المستقبل*، *الرسالة*، *وسط النقل*، و*البروتوكول*.

## الخصائص الأساسية

- **التسليم الصحيح**: وصول البيانات إلى الجهاز المقصود فقط.
- **الدقة**: وصول المعلومات ==دون أخطاء أو تلف== أثناء الإرسال.
- **الوقت المناسب**: التأخير الزائد يضر بالمكالمات الصوتية والبث المباشر.
- **التذبذب (Jitter)**: اختلاف زمن وصول الحزم المتتالية.

## قائمة المراجعة

- [x] مراجعة طبقات نموذج OSI
- [ ] حل تمارين العنونة IP
`;
