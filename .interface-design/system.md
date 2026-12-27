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

## Signed-In Library Home (`/home`)
- **Auth-Aware Brand Routing**: The brand icon in `StudioHeader`, `LandingPage`, and `LegalPage` routes to `/home` when signed in and `/` when signed out. `AuthPage` defaults `?next=` to `/home`. Unauthenticated visits to `/home` redirect to `/`.
- **Welcome Hero Card**: `.studio-card bg-[#fcf8e8]` with Caveat kicker (`text-[#2347a8]`), primary actions (`New note`, `Import PDF`, `Open Studio`), and a 4-column compact stats strip (`tabular-nums`).
- **Filter & View Toolbar**: Pill container (`border-2 border-[#1e242b] bg-[#f7f5f0] shadow-[2px_2px_0px_#1e242b]`) using a Framer Motion `layoutId="home-filter-pill"` active indicator, paired with search input, sort select, and grid/list toggle.
- **Miniature Sheet Preview Cards (`SheetPreviewCard`)**: Wrapped in `InteractiveCard` (`tiltAmount={3.5}`). Top preview (`h-44 border-b-2 border-[#1e242b]`) mirrors the manuscript's actual paper tint, line pattern (ruled/grid/dotted/blank/mockup tone), handwriting font, and ink color, with compact status pills (`Active` gold, `PDF` cobalt, `Exported` forest) and a soft bottom gradient fade into the paper tint.
- **List View**: `.studio-card-sm` rows with a compact `h-12 w-10` paper swatch thumbnail (`Aa` / `أ`), metadata (`tabular-nums`), inline duplicate/delete actions, and an `Open` action button.

## Shared UI Primitives & Navigation Patterns
- **Custom Select (`src/components/StudioSelect.tsx`)**: Replaces all native `<select>` elements across the app. Portal-rendered to `document.body` (`z-[110]`) with auto-flip and RTL-aware alignment. Popover uses parchment cream (`#fcf8e8`), `border-2 border-[#1e242b]`, `shadow-[4px_4px_0px_#1e242b]`, highlighter gold (`#ecd66d`) active option, warm stone (`#ece7d8`) hover, and forest green (`#245c43`) checkmark. Supports `variant="pill"` (toolbars) and `variant="compact"` (inspector), font-family previews, badges, and full WAI-ARIA `listbox` keyboard navigation.
- **Custom Tooltip (`src/components/StudioTooltip.tsx`)**: Replaces native browser `title` tooltips. Portal-rendered to `document.body` (`z-[120]`) with smart viewport clamping, auto top/bottom flipping, `140ms` hover delay (instant on `:focus-visible`), parchment cream (`#fcf8e8`), `border-[1.5px] border-[#1e242b]`, `shadow-[2px_2px_0px_#1e242b]`, rotated pointer diamond, and optional highlighter-gold shortcut keycap chip.
- **Top Navigation Bars (`HomePage.tsx` & `StudioHeader.tsx`)**:
  - Sticky `h-16` header with `border-b-2 border-[#1e242b] bg-[#f7f5f0]/95 backdrop-blur-md`.
  - Use CSS Grid (`md:grid-cols-[1fr_auto_1fr]` on `/home`, `lg:grid-cols-[1fr_minmax(200px,380px)_1fr]` on `/studio`) so the center navigation switcher or editable document title sits mathematically centered regardless of asymmetric side control widths.
  - Lock all header action controls (language switch, profile link, secondary tools, primary CTA) to a uniform `h-9` baseline.
  - On `/home`, wrap the `Library` / `Studio` switcher in a recessed track (`rounded-xl border-2 border-[#1e242b] bg-[#ebe7dc] p-1 shadow-[2px_2px_0px_#1e242b]`) with a crisp `#ecd66d` `layoutId="home-nav-pill"` active indicator.
  - On `/studio`, separate the brand mark from tool buttons with a subtle vertical divider (`bg-[#1e242b]/18`).
- **Library Search Input (`HomePage.tsx`)**: Sized `min-w-[235px] sm:w-72 md:w-80` with conditional end padding (`query ? 'pe-8' : 'pe-3.5'`) so full placeholder text never clips.
- **Auto-Title & RTL Title Input (`src/engine/titleHelper.ts`, `StudioHeader.tsx`)**: New blank manuscripts start unlocked (`titleLocked: false`) and live-derive their title from the first meaningful non-empty line (Markdown markers stripped, word-boundary truncated). Uploading or replacing with a PDF sets and locks the title to the cleaned PDF filename (`.pdf` stripped). Manual non-empty edits lock the title (`titleLocked: true`); clearing the title unlocks it without fighting mid-keystroke. The centered header input uses `dir="auto"` and `placeholder:text-[#5c636d]/70` so LTR/RTL titles align naturally.
