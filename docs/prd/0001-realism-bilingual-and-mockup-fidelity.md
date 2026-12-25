# PRD: Inkcraft Realism, Bilingual Pairing & Mockup Fidelity

## Problem Statement

Inkcraft already converts Markdown and imported PDFs into realistic handwritten pages on Flat Sheets and photographed Notebook Mockups in English (LTR) and Arabic (RTL). However, several high-impact fidelity bugs and missing capabilities prevent the output from looking indistinguishable from real handwritten notebooks—especially for bilingual writers, students, and users uploading custom notebook photos:

1. **Facing-Page Pair alignment drift:** When a user uploads separate Left and Right photos for a Facing-Page Pair, pagination and line snapping currently reuse only the Right page's ruled-line grid. Even pages (the Left photo) drift off their actual printed lines in both preview and export.
2. **Broken nested inline Markdown:** Splitting text on custom highlight markers (`==...==`) before invoking the Markdown lexer breaks combinations like bold-with-highlight, nested lists, and structured blockquotes.
3. **Unstyled, axis-aligned tables and code blocks:** Tables drop inline styles, ignore custom Glyph Sets, and remain rigidly horizontal on tilted or curved notebook photos while surrounding handwritten lines follow the ruled-line slope.
4. **Single-face bilingual compromise:** Mixed English + Arabic Manuscripts must pick one Handwriting Face for both scripts, forcing either Arabic or Latin words into an unnatural secondary fallback.
5. **Static realism across pages:** Imperfection jitter is statistically identical from line 1 of page 1 to the bottom of page 6. Real handwriting loosens, tilts slightly more, and varies in ink flow as a writer progresses.
6. **Limited custom-photo framing:** Users who photograph a notebook at a desk angle only have rectangular bounds and global tilt adjustment, leaving trapezoidal perspective distortion uncorrected.
7. **No open-book spread view or personal stamps:** Users cannot preview or export Facing-Page Pairs side by side as an open notebook spread, nor insert a reusable handwritten signature or date stamp seamlessly into the ink layer.

## Solution

Deliver a cohesive **Realism, Bilingual Pairing & Mockup Fidelity** release that fixes the three core rendering/parsing bugs and adds five differentiating, local-first features—all integrated into the existing Canvas 2D single-source-of-truth pipeline, Inspector controls, and saveable Looks:

- **Per-page Facing-Page Pair line grids:** Resolve the exact Left or Right line grid (with adjustments) per page during pagination, preview, and high-DPI export.
- **Unified inline & block Markdown parser:** Replace ad-hoc pre-splitting with a proper single-pass parser supporting nested inline styles (`==highlight==`, `<u>underline</u>`, bold, italic, strike, code, links), nested lists, and structured blockquotes.
- **Styled, slope-aware tables & code blocks:** Render table cells using the same styled token pipeline (including custom Glyph Sets) and tilt tables/code blocks subtly to match the active ruled-line slope.
- **Writing Fatigue & Pen-Pressure curve:** Add a lean Fatigue control inside the Realism Profile that progressively introduces subtle drift, slant, size looseness, and pen-flow variation down each page and across multi-page Manuscripts, deterministically seeded by the Rewrite Seed.
- **Bilingual Paired Faces:** Allow pairing a primary Arabic Handwriting Face and a secondary Latin Handwriting Face inside Typography settings and Looks, with automatic baseline and visual-size harmonization on mixed-script lines.
- **Two-Page Open-Book Spread Preview & Export:** Add a side-by-side spread view toggle in the live preview and an optional spread export mode (PNG/PDF) built directly on existing Facing-Page Pair and mirror-margin rules.
- **Perspective 4-Corner Quad Warp:** Upgrade custom Notebook Mockups with optional 4-corner quad handles so ink warps naturally onto angled notebook photographs inside the browser using Canvas 2D subdivision/homography projection.
- **Signature & Date Stamp Blocks:** Add a one-time local signature/doodle capture pad and support `[[signature]]` and `[[date]]` Markdown tags that render through the exact same multiply-blended, optics-matched ink layer.

All new capabilities remain strictly local-first (no backend storage, no paid tier) and save cleanly inside Manuscripts and Looks.

## User Stories

### Core Bug Fixes

1. As a user with a custom Facing-Page Pair mockup, I want even and odd Pages to each snap to their own detected ruled-line grid, so that text never drifts off the lines on the Left photo.
2. As a user exporting a multi-page PDF or ZIP on a custom Facing-Page Pair, I want the exported Pages to match the live preview line-for-line, so that what I see is what I download.
3. As a user writing rich Markdown, I want nested inline combinations like bold inside highlight, underline inside italic, or code inside bold to render accurately, so that my formatting never breaks or displays raw syntax tokens.
4. As a user writing structured notes, I want nested bullet lists and blockquotes containing multiple paragraphs or lists to paginate cleanly, so that complex outlines translate faithfully to handwritten Pages.
5. As a user adding Markdown tables, I want cell text to preserve bold, italic, underline, and highlight styles and use my custom Glyph Set when active, so that tables match the rest of my Page.
6. As a user placing tables or code blocks on a photographed Notebook Mockup, I want them to align subtly with the local ruled-line angle, so that they look drawn on the page rather than pasted on top.
7. As a user using a custom Latin Glyph Set on a bilingual Manuscript, I want a clear notice that Arabic words fall back to the paired Arabic Handwriting Face, so that I am never surprised by mixed-face output.

### Writing Fatigue & Pen-Pressure

8. As a student generating multi-page handwritten notes, I want a Writing Fatigue control in the Realism Profile, so that later lines and later Pages look naturally looser and more human.
9. As a user adjusting Writing Fatigue, I want deterministic output driven by the Rewrite Seed, so that preview and high-DPI export match identically.
10. As a user shuffling the Rewrite Seed, I want pen-flow fades and subtle fatigue variations to regenerate naturally, so that I can pick the most authentic variation.
11. As a user saving a Look preset, I want my Writing Fatigue setting saved alongside the other Realism Profile parameters, so that I can reuse it with one tap.
12. As a user setting Writing Fatigue to zero, I want the current uniform realism behavior preserved completely, so that existing tidy Looks remain unchanged.

### Bilingual Paired Faces

13. As a bilingual Arabic/English writer, I want to choose a primary Arabic Handwriting Face and a separate Latin Handwriting Face in one Manuscript, so that Arabic terms and English technical terms both look authentically handwritten.
14. As a user mixing Arabic and English in the same sentence, I want automatic baseline and visual-size matching between the paired faces, so that inline words sit cleanly on the same ruled line.
15. As a user with a custom Latin Glyph Set, I want to pair it with any built-in Arabic Handwriting Face, so that my own English handwriting can coexist naturally with realistic Arabic script.
16. As a user saving a Look preset, I want the paired face selection saved inside the Look, so that switching between bilingual presets is effortless.
17. As a user working in a single-script Manuscript, I want the secondary face selector to stay optional and unobtrusive, so that the inspector stays clean and focused.

### Two-Page Open-Book Spread Preview & Export

18. As a user working on a Facing-Page Pair or mirrored Flat Sheet, I want a toggle to preview two consecutive Pages side by side as an open book, so that I can judge overall spread balance and margins.
19. As a user reading an RTL Arabic Manuscript in spread view, I want Page order to mirror naturally (Page 1 on the right, Page 2 on the left), so that the open book matches real Arabic notebooks.
20. As a user navigating a spread preview, I want next/previous controls to step cleanly by spreads and show the active Page range (e.g., `2–3 / 6`), so that navigation feels intuitive.
21. As a user exporting my Manuscript, I want an option to export facing Pages as combined spread images (PNG/ZIP or landscape PDF pages), so that I can share realistic open-notebook shots.
22. As a user on a narrow mobile screen, I want spread preview to gracefully default to single-Page view or offer a clean zoomable horizontal view, so that readability is never compromised.

### Perspective 4-Corner Quad Warp

23. As a user uploading a notebook photo taken at a desk angle, I want to drag four corner handles onto the paper sheet corners, so that ink maps accurately in perspective onto the real photo.
24. As a user tuning a custom mockup, I want quad warp to work smoothly alongside auto-detected ruled lines and paper bounds, so that lines stay inside the physical sheet edges.
25. As a user who takes flat top-down photos, I want quad warp to remain optional (defaulting to the standard rectangular bounds), so that I am never forced into extra setup steps.
26. As a user exporting at high DPI with quad warp enabled, I want the warped ink to stay crisp and blended with the photo's multiply lighting profile, so that exports match preview quality.
27. As a user resetting perspective corners, I want a one-tap Reset Corners action, so that I can easily revert if I drag a handle too far.

### Signature & Date Stamp Blocks

28. As a user signing a handwritten letter or assignment, I want to draw and save my personal signature once on an in-app canvas pad, so that I can reuse it across any Manuscript locally on my device.
29. As a user writing Markdown, I want to insert `[[signature]]` on a line to place my saved signature blended into the same Ink color and paper optics, so that it looks truly signed with the same pen.
30. As a user writing dated journal or lecture notes, I want to insert `[[date]]` to render the current (or formatted) date inline or on a header line, so that I can stamp dates effortlessly.
31. As a user who deletes or has not created a signature yet, I want `[[signature]]` to show a subtle placeholder hint in preview instead of crashing or silently disappearing, so that I know what to do next.
32. As a user customizing Ink color, I want my saved signature mask to automatically adopt the active Ink color and subtle pressure softness, so that I never have to re-draw my signature for blue vs. black ink.

## 'Polishing' Requirements

- **Zero regression on default Looks:** Existing Manuscripts and built-in Looks must render identically when Fatigue is `0`, no secondary face is selected, and no perspective quad is configured.
- **Deterministic preview/export parity:** Every new feature (Fatigue, Paired Faces, Quad Warp, Spreads, Stamps) must produce byte-identical visual layout between preview and 2x/3x export for the same Rewrite Seed.
- **Full EN/AR UI localization:** Every new label, tooltip, empty state, and error hint must be translated cleanly in both English and Arabic UI modes, respecting RTL layout.
- **Consistent domain terminology:** Use `Manuscript`, `Page`, `Paper`, `Flat Sheet`, `Notebook Mockup`, `Facing-Page Pair`, `Handwriting Face`, `Glyph Set`, `Ink`, `Realism Profile`, `Look`, and `Rewrite Seed` consistently in UI copy.
- **Accessible & responsive controls:** Draggable quad handles and spread toggles must support pointer and keyboard nudging/focus states, with graceful fallbacks on touch/mobile viewports.
- **Graceful optical blur fallback:** Ensure Ink softness compositing degrades cleanly on browsers with partial Canvas filter support (e.g., older Safari/iOS WebKit) without dropping ink or turning text solid black.
- **Local-first persistence safety:** Schema additions to persisted Manuscripts, Custom Mockups, Looks, and Signatures must be strictly optional with safe defaults so existing IndexedDB payloads hydrate seamlessly with zero data loss.

## Implementation Decisions

- **Per-page line grid resolver (deep module):** Introduce a dedicated pure helper that accepts the active Paper configuration, saved custom mockups, page index, and reading direction, returning the exact adjusted line grid, paper bounds, and lighting profile for that specific Page. Both live preview and exporters call this single resolver so parity is guaranteed.
- **Unified Markdown block & inline parser (deep module):** Refactor the Markdown parser so custom inline syntax (`==highlight==`, `<u>underline</u>`, `[[signature]]`, `[[date]]`) is handled cleanly as custom inline/block tokens within a single AST pass rather than regex pre-splitting before lexing. Preserve nested inline flags and recurse into nested lists and blockquotes.
- **Writing Fatigue curve calculator (deep module):** Extract a pure, deterministic function mapping `(fatigueLevel, pageIndex, totalPages, lineProgressY, seed)` to subtle bounded multipliers for baseline drift, slant angle, scale looseness, spacing jitter, and ink opacity/pen-flow fade. Call it inside the page renderer without mutating base Typography or Realism settings.
- **Bilingual face resolution:** Add an optional secondary script face ID to the Typography configuration (and Look presets). Introduce a small pure resolver returning the appropriate Handwriting Face, visual scale multiplier, and baseline offset for each word token based on script detection (`Latin` vs `Arabic`).
- **Styled table & code-box rendering:** Reuse the existing inline span tokenizer and word/glyph renderer for table cells so bold/italic/highlight/underline and Glyph Sets work consistently. Compute the local ruled-line angle at the item's midpoint and rotate the table or code box gently around its baseline anchor when snapped to a curved/tilted mockup.
- **Spread layout & export mode:** Build a lightweight spread compositor that pairs consecutive rendered Page canvases (honoring LTR vs RTL book order) for both side-by-side preview and optional spread PNG/ZIP/PDF export—reusing the single-Page canvas renderer as the sole source of truth.
- **Perspective 4-corner quad warp:** Add an optional normalized 4-corner quad field to custom mockups (defaulting to null/rectangular). Implement a pure homography/mesh-subdivision warp routine that projects the offscreen ink canvas onto the destination quad on photographed mockups, preserving multiply blending and paper-edge clipping.
- **Signature storage & stamp rendering:** Store the user's signature as a monochrome alpha-mask PNG data URL inside the local persisted store (reusing the same alpha-mask tinting pattern used by Glyph Sets). Render `[[signature]]` and `[[date]]` blocks onto the ink canvas before the optical softness and multiply pass so they inherit photo lighting and hand occlusion automatically.
- **Lean v1 UI & Looks integration:** Surface Fatigue in the Realism inspector tab, secondary script face in the Handwriting tab, Spread toggle in the Preview toolbar (and spread option in Export), 4-corner handles inside the Custom Mockup editor, and a compact Signature Pad inside the Custom Studio / Handwriting modal. All relevant settings serialize directly inside Look presets.
- **Test infrastructure:** Add Vitest as a dev dependency with a fast Node-compatible test script for pure engine modules (no browser/GPU required for core logic tests).

## Testing Decisions

- **What makes a good test:** Test external behavior and deterministic outputs of pure domain/engine modules—not internal helper call counts, React DOM snapshots, or styling classes. Given the same inputs and Rewrite Seed, assertions verify exact parsed AST structures, resolved line grids, bounded fatigue curves, paired face selection, and pagination invariants.
- **Modules to test with Vitest:**
  - **Markdown parser:** Nested inline styles (`**bold ==highlight==**`, `<u>*italic*</u>`), nested lists, multi-paragraph blockquotes, `[[signature]]`, `[[date]]`, tables with inline styles, and explicit page breaks.
  - **Per-page line grid resolver:** Single-photo mockups, Facing-Page Pairs (both LTR and RTL even/odd swaps), `swapSides`, flat sheets, and line offset/tilt adjustments.
  - **Writing Fatigue curve:** Zero fatigue returns identity multipliers; increasing fatigue grows smoothly across line progress and page index; identical seeds yield identical outputs; values remain strictly clamped within readable bounds.
  - **Bilingual face resolver:** Script detection on pure Arabic, pure Latin, numbers/punctuation, and mixed lines; graceful fallback when no secondary face is configured or when a custom Glyph Set encounters Arabic.
  - **Pagination invariants:** Multi-page overflow, explicit page breaks, tables and code boxes fitting within margins, and facing-page line-count differences when Left and Right line grids have different line counts.
- **Manual visual verification:** Build and inspect live preview + exported PNG/PDF output for a custom Facing-Page Pair, a tilted quad-warped photo, an Arabic+English mixed Manuscript, a spread export, and a signed note in desktop and mobile viewports.
- **Prior art:** The repository does not currently include an automated test runner; this PRD introduces the first Vitest suite under the engine layer to establish a clean, fast pattern for future features.

## Out of Scope

- Connected Arabic cursive Glyph Set capture via Guided Template Sheets (remains deferred per ADR 0004).
- Server-side storage, cloud syncing of signatures/custom mockups, or AI/ML image-to-font generation.
- Full LaTeX/MathJax equation layout or Mermaid diagram-to-handwriting conversion (candidate follow-up PRD).
- Paid tiers, subscriptions, or gating any of these features behind payment.
- Automatic computer-vision detection of arbitrary skewed 4-corner paper quads from raw photos (v1 provides manual draggable corner handles with Reset).
- Per-page custom font or per-page ink overrides inside a single Manuscript.

## Further Notes

- Check ADR 0001 (local-first client-only) and ADR 0002 (Canvas 2D single source of truth): every feature in this PRD stays 100% browser-local and renders through the canonical Canvas 2D pipeline.
- Recommended execution order: land the three bug fixes + Vitest setup first to establish a rock-solid baseline, then layer Writing Fatigue and Bilingual Paired Faces, followed by Spread Preview/Export, Signature/Date Stamps, and finally 4-Corner Quad Warp.
