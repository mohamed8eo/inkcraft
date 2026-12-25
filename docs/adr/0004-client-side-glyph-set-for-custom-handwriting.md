# Client-side Glyph Set for custom handwriting

Custom **Handwriting Faces** created from user handwriting are captured via a **Guided Template Sheet** (printable with corner markers or drawn on-screen) and stored locally in `IndexedDB` as monochrome alpha-mask **Glyph Sets** rendered directly by the Canvas 2D engine—rather than compiling `.ttf` font binaries or calling a server-side AI vision pipeline.

## Considered Options

- **Server-side AI/vision font synthesis**: Rejected because it breaks our local-first privacy guarantee ([0001-local-first-client-only.md](0001-local-first-client-only.md)), requires backend storage for personal handwriting photos, and introduces per-user API costs.
- **In-browser `.ttf` vector font compilation**: Rejected for v1 because reliably tracing noisy smartphone photos into clean Bézier outlines with consistent bearings, kerning, and alternate variants is fragile and doesn't add value inside our Canvas 2D single-source-of-truth renderer ([0002-canvas-2d-single-source-of-truth.md](0002-canvas-2d-single-source-of-truth.md)).

## Consequences

- Extracted glyphs are stored as clean transparency masks so the studio's **Ink** colors and **Realism Profile** jitter work natively with the user's own handwriting.
- Optional alternate letter variants (Sheet 2) are cycled deterministically by the **Rewrite Seed** for natural, non-robotic repetition.
- v1 targets Latin scripts (`A–Z`, `a–z`, `0–9`, punctuation); connected Arabic cursive contextual forms are deferred to a follow-up design.
- Missing or cleared glyphs gracefully fall back to a matching built-in **Handwriting Face**.
