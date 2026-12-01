# Mad-Eye Moody Lens — Design Notes (Kwezy Design Language Adaptation)

## 1. Live Reference Inspection Status
- **Target reference:** `https://kwezy.com`
- **Live measurement status:** **Not measured.** Chrome DevTools MCP could not attach (`DevToolsActivePort` was unavailable because Chrome remote debugging was not enabled in this environment).
- **Basis for initial token values:** All palette, typography scale, motion timing, and layout rhythm values below come from the **supplied design brief estimates** and WCAG 2.2 AA contrast verification, rather than live-measured browser values. If browser inspection becomes available in verification, measured differences will be recorded in an update to this file.

## 2. Token Mapping & Contrast Notes
| Token | Value | Source / Purpose |
| --- | --- | --- |
| `--paper` | `#f4f4f1` | Brief estimate — warm off-white page ground |
| `--ink` | `#0d0d12` | Brief estimate — primary ink & dark section surfaces |
| `--ink-soft` | `#6b6b6b` | Brief estimate — muted body copy on `--paper` (~4.85:1 contrast, passes AA) |
| `--ink-faint` | `#9a9a96` | Brief estimate — reserved for input placeholders & non-text accents only |
| `--hairline` | `#dcdcd6` | Brief estimate — 1px section/row/card dividers |
| `--blue` | `#0a33b5` | Brief estimate — primary action fill, links, active underlines, icons |
| `--blue-hover` | `#082a96` | Brief estimate — primary button hover |
| `--blue-soft` | `#8a9bd0` | Brief estimate — hero rotating accent word |
| `--real` / `--real-bg` | `#2f6b4f` / `#e6efe9` | Brief estimate — authentic band (~5.6:1 AA pass) |
| `--uncertain` / `--uncertain-bg` | `#7c5c12` / `#f3ecd9` | Adjusted from `#9a7420` (3.63:1) to `#7c5c12` (~5.39:1 AA pass) |
| `--fake` / `--fake-bg` | `#a33a2a` / `#f3dfdb` | Brief estimate — likely manipulated band (~4.78:1 AA pass) |

## 3. Self-Hosted Typography (SIL OFL)
All Google Fonts `<link>` requests were removed from `index.html`. Self-hosted `.woff2` files are stored under `public/fonts/` (`126 KB` total) with fallback metric overrides to limit CLS:
- **Display headings (`--font-display`):** `Plus Jakarta Sans` (weights `600`, `700`) — tight geometric grotesk replacing `Playfair Display` and `Space Grotesk`.
- **Body UI (`--font-sans`):** `Inter` (weights `400`, `500`, `600`) — neutral grotesk replacing hard-coded `'Inter'` inline overrides.
- **Technical data (`--font-mono`):** `IBM Plex Mono` (weights `400`, `500`) — used strictly for digests, byte offsets, hex grids, signatures, and numerical tables (`font-variant-numeric: tabular-nums`).

## 4. Motion Defaults
- Easing: `--ease: cubic-bezier(0.22, 1, 0.36, 1)`
- Durations: `--t-fast: 200ms`, `--t-base: 400ms`, `--t-slow: 800ms`
- Reduced motion: `@media (prefers-reduced-motion: reduce)` disables reveal/row/swap motion and leaves all content immediately visible.
