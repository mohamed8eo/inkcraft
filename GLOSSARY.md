# Inkcraft — Handwriting Studio

A local-first web studio that transforms structured Markdown text and imported PDFs into realistic handwritten pages with full visual customization in both English (LTR) and Arabic (RTL).

## Language

**Manuscript**:
A user's saved project containing Markdown source text, **Look** settings, and custom **Paper** configuration, stored locally on their device.
_Avoid_: Document, file, note, draft

**Page**:
A single paginated visual output surface generated from a **Manuscript**, ready for preview or export.
_Avoid_: Sheet (use **Paper** for the background medium), slide

**Paper**:
The background medium beneath the handwriting, either a procedurally drawn **Flat Sheet** or a photographed **Notebook Mockup**.
_Avoid_: Canvas, background, template

**Flat Sheet**:
A clean, procedurally drawn **Paper** style (blank, ruled, grid, dotted, exam sheet, or Cornell notes) optimized for sharp digital reading and printing.
_Avoid_: Plain page, printable background

**Notebook Mockup**:
A photographed **Paper** surface (built-in or user-uploaded) where handwriting is aligned inside user-adjusted margins or perspective corners. User-created mockups may be named, saved privately on the device, and composed of either a single photo or a **Facing-Page Pair**.
_Avoid_: Real photo, scan, camera page

**Facing-Page Pair**:
A pair of photographed **Paper** surfaces—a Left **Page** and a Right **Page**—used together on alternating even/odd facing pages of a **Manuscript** (when only one photo is uploaded, it is reused and optionally mirrored horizontally).
_Avoid_: Double page, spread image

**Handwriting Face**:
A curated, authentic handwriting typeface tagged with its supported script (`Latin`, `Arabic`, or both) and realism rating, or a user's private **Glyph Set** captured from their own handwriting.
_Avoid_: Font (in user-facing domain language)

**Guided Template Sheet**:
A structured printable or on-screen sheet of labeled character boxes (core alphabet/digits/punctuation, plus an optional variation sheet) with corner alignment markers used to capture a user's handwriting.
_Avoid_: Font sheet, sample form, scan template

**Glyph Set**:
The private, device-local collection of extracted character shapes—including optional alternate letter variants cycled by the **Rewrite Seed**—that renders text in a user's own handwriting.
_Avoid_: Bitmap pack, font file, OCR cache

**Ink**:
The color, opacity, and subtle pressure variation applied to strokes rendered on a **Page**.
_Avoid_: Text color, pen color

**Realism Profile**:
The collection of subtle imperfection controls (baseline drift, word slant, spacing jitter, stroke-weight variance, crossed-out corrections, paper grain, lighting shade, and camera blur) that make output look written by hand.
_Avoid_: Effects, filters, jitter

**Look**:
A one-tap saved preset bundling a **Handwriting Face**, **Ink**, **Paper**, spacing, **Margin Box**, and **Realism Profile**.
_Avoid_: Theme, style preset

**Margin Box**:
The writable boundary on a **Page** (defined in millimetres, with optional mirror margins for even/odd facing pages and draggable preview handles) that keeps handwriting aligned with the underlying **Paper**.
_Avoid_: Padding, bounding box

**Hand-Drawn Accent**:
An organic Canvas-rendered Markdown decoration—such as a squiggly heading underline, marker highlight, pen checkbox, blockquote margin bar, wobbly divider, or imperfect table grid—that visually integrates formatting into the handwriting.
_Avoid_: Rich text style, widget

**Rewrite Seed**:
The deterministic random seed controlling a **Page**'s **Realism Profile** variations so preview and high-DPI export match identically and can be shuffled on demand.
_Avoid_: Randomizer, cache key

**Guest Mode**:
Using the **Inkcraft** studio immediately without signing in, saving **Manuscripts** locally on the device while prompting for a free sign-in on **Member Features**.
_Avoid_: Free trial, anonymous tier

**Member Feature**:
A capability unlocked for free by signing in (Email/Password, Google, or GitHub)—never gated by payment or subscription.
_Avoid_: Pro feature, Starter+, paid tier

**Ad Slot**:
A designated, non-intrusive Google AdSense placement inside the app (landing section, **Export** countdown banner, or compact inspector card), with zero popups or on-click hijack ads.
_Avoid_: Pop-up, interstitial hijack

**Export Wait**:
A brief, respectful 5-second countdown displaying an **Ad Slot** while high-DPI pages render locally for download.
_Avoid_: Paywall delay, forced video wall
