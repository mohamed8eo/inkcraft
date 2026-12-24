# Inkcraft Design System

## Direction
Tactile neo-brutalist stationery studio ("Warm Desk & Parchment"). Designed for students converting Markdown notes and PDFs into realistic handwritten notebook pages in English (LTR) and Arabic (RTL).

## Palette Tokens (`src/index.css`)
- **Desk Canvas**: `--desk-bg: #ebe7dc` with subtle dot grid `--desk-dot: rgba(30, 36, 43, 0.11)`
- **Surface Elevation**:
  - `--surface: #f7f5f0` (primary cards / panels)
  - `--surface-raised: #ffffff` (inputs, buttons, active popovers)
  - `--surface-muted: #e6e3da` (recessed wells)
  - Preview Stage: `#dfd9cc` with soft radial vignette
- **Ink & Borders**:
  - `--ink-border: #1e242b` (crisp 2px stationery borders)
  - `--ink-text: #1b2026`
  - `--ink-subtle: #5c636d`
- **Brand & Accents**:
  - `--accent-gold: #ecd66d` / `--accent-gold-strong: #dfc242` (selection, highlight, slider thumb)
  - `--accent-forest: #245c43` / `--accent-forest-hover: #1d4d37` (primary CTA & success)
  - `--accent-cobalt: #2347a8` (links, slider fill, active accents)
  - `--accent-crimson: #942934` (destructive / errors)

## Depth Strategy
Committed hard-offset stationery shadows (no soft blurred SaaS shadows):
- Cards: `border: 2px solid var(--ink-border); border-radius: 18px; box-shadow: 3px 3px 0px #1e242b;`
- Small Cards: `border: 2px solid var(--ink-border); border-radius: 12px; box-shadow: 2px 2px 0px #1e242b;`
- Tactile Buttons (`.studio-btn`): lift `(-1px, -1px)` on hover, press `(1px, 1px)` on active.

## Typography
- **UI (LTR)**: `'Inter', system-ui, sans-serif`
- **UI (RTL)**: `'Playpen Sans Arabic', 'Inter', system-ui, sans-serif`
- **Editorial Accent (LTR only)**: `'Caveat', cursive`
- **Handwriting Previews**: Loaded Google Fonts / custom user fonts with `dir` synced to script.

## Layout & Spacing
- Base unit: `4px` (Tailwind standard scale).
- **Desktop Studio Shell**: Locked to viewport (`lg:h-dvh lg:overflow-hidden`) with 3 columns (`minmax(300px,0.95fr) minmax(420px,1.3fr) minmax(340px,410px)`), `gap-3`, `p-3`, and `lg:grid-rows-[minmax(0,1fr)]`.
- Only internal regions scroll: the Markdown textarea (left) and inspector panel body (right).
- **Middle Live Preview**: Uses a `container-type: size` stage wrapping the A4 sheet sized with:
  ```css
  width: min(100cqw, calc(100cqh * 840 / 1188));
  height: min(100cqh, calc(100cqw * 1188 / 840));
  ```
  with `<canvas className="absolute inset-0 h-full w-full" />` so the entire page and bottom pagination dock are always visible without scrolling.
- **RTL / LTR**: Always use logical properties (`start`/`end`, `ms-`/`me-`, `ps-`/`pe-`, `border-e-`), mirror directional icons with `rtl:rotate-180`, and flip range slider gradients in `[dir='rtl']`.
