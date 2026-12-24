# Canvas 2D as single rendering engine

Both the live interactive **Page** preview and the exported PNG/PDF files are rendered by the same Canvas 2D engine rather than HTML/CSS DOM layouts.

## Considered Options

- **HTML/CSS DOM + `html2canvas`**: Rejected because DOM layout drifts from exported raster images, struggles with realistic camera blur/paper grain/blend modes, and makes deterministic per-word jitter and hand-drawn Markdown accents brittle.
- **WebGL / custom shaders**: Rejected for v1 because Canvas 2D natively leverages the browser's HarfBuzz shaping engine for connected Arabic RTL text and mixed bidirectional lines without building a custom text-shaping pipeline.

## Consequences

- Arabic cursive joining and mixed LTR/RTL runs work natively via `ctx.fillText` with explicit line direction.
- High-DPI exports simply re-run the same layout/draw pass at 2×–3× scale with the same deterministic PRNG seed, guaranteeing pixel-faithful preview-to-export parity.
- Heavy multi-page previews should render lazily (current page + adjacent thumbnails) and debounce rapid slider updates so mobile stays smooth.
