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
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables reveal/row/swap motion and leaves all content immediately visible.

## 5. Phases 2–4 Implementation Notes & Deliberate Deviations
- **Home architecture:** Replaced the previous grid-backdrop / reveal landing page with Kwezy-inspired section rhythm (`Hero` rotating word swap, `DetectorsAndTools` 8 interactive hairline `<Row>`s with `.mml-row--active`, `Analyser` dropzone + accessible arrow-key media tabs + pipeline aside, `WhoItsFor` 4 stakeholder cards, `ModelStats`, `Workflow`, `History`, `Limitations`, `FaqSection`, and dark `GetStartedSection` + `Footer`).
- **Accessibility improvements:** Added `.mml-skip-link`, full `aria-label` on the rotating hero heading, keyboard arrow-key navigation on tablists (`Analyser` + `Tabs`), `Escape` / focus-return handling on dialogs (`StakeholderModal`, `ExternalProviderModal`), and colour + shape + text indicators on `VerdictBadge` rather than colour alone.
- **Forensic utilities unification:** Consolidated all 5 utility routes (`DuplicateDetector`, `sha256`, `exif-viewer`, `file-signature-analyzer`, `hex-viewer`) under `.utility-page > .container` with the shared `<ToolSubnav>` hairline bar, flat `--paper` cards, `--blue` square controls, and `--font-mono` tabular readouts, removing duplicated inline pill navigation bars and obsolete `.bonsai-btn-*` legacy selectors.
- **Deliberate functional preservations:** Kept `HexRow` keyboard focus/selection attributes, `Analyser` and `ExternalResultCard` API workflows, Google OAuth state handling in `StakeholderModal`, and all non-commercial / academic caveat copy intact across backend parity bounds.

## 6. Post-Review Typography Calibration & Interaction Fixes
- **Font choice & approximation:** Live computed CSS inspection of `kwezy.com` could not be executed in this environment (`DevToolsActivePort` unavailable). Self-hosted SIL OFL `Plus Jakarta Sans` (display at `600` semi-bold instead of `700` to reduce heavy rounded counters), `Inter` (`400`/`500`/`600` UI & body), and `IBM Plex Mono` (`400`/`500` hashes/offsets/hex) are retained as open-licence approximations with refined weight, tracking, and responsive `clamp()` sizing:
  - Homepage Hero H1 (`.hero__title`, `.mml-heading-hero`): `clamp(2.5rem, 5.4vw, 5.25rem)` (~`77.8px` at `1440px`, capped `84px` at `1920px`, `font-weight: 600`, `line-height: 1.05`, `letter-spacing: -0.03em`, `max-width: 17ch`).
  - Utility Page H1 (`.mml-heading-utility`): `clamp(2rem, 4.1vw, 4.125rem)` (~`59px` at `1440px`, capped `66px` at `1920px`, `font-weight: 600`, `line-height: 1.06`, `letter-spacing: -0.028em`, `max-width: 24ch`).
  - Section H2 (`.mml-heading-section`): `clamp(1.75rem, 3vw, 2.875rem)` (~`43.2px` at `1440px`, capped `46px` at `1920px`, `font-weight: 600`).
  - Card & Row Headings: `20px–25px` (`1.25rem–1.5625rem` / `1.3125rem`).
  - Body text (`body`, `.mml-lede`, `.hero__lede`): `16px–18px` (`1rem–1.125rem`).
  - Navigation (`.site-nav__link`, `.site-nav__trigger`, `.mml-subnav__link`): `15px` (`0.9375rem`); header height `--header-height: 72px`.
  - Eyebrow labels (`.mml-eyebrow`, `.label`): `12px` with tightened tracking (`0.14em` / `0.12em`).
- **Tools dropdown fix (`Chrome.tsx`):** Removed conflicting `onMouseEnter`/`onMouseLeave` hover handlers that opened the menu right before `onClick` toggled it shut and triggered premature closes across the trigger-to-menu gap; switched to deterministic click/touch toggle + `pointerdown` outside-close + `focusin` tab-out close + `Escape` + `ArrowUp`/`ArrowDown`/`Home`/`End` + `popstate`/`hashchange` cleanup.
- **Offline communication:** Propagated `backendState` into `Analyser`, `ModelStats`, and `DuplicateDetector` so offline states render explicit warnings instead of ambiguous `"Unknown"` tags.

## 7. Application-Wide Hierarchy, Emphasis & Progressive Disclosure
- **Font weight loading verification:** Self-hosted `inter-400.woff2`, `inter-500.woff2`, and `inter-600.woff2` (plus `plus-jakarta-sans-600/700` and `ibm-plex-mono-400/500`) provide up to weight `600` for body copy. Mapped `strong, b` globally to `font-weight: 600` with dark `--ink` color so critical phrases do not rely on synthetic `700` fallback.
- **Level 1 / 2 / 3 hierarchy:** Introduced `<Disclosure>` (`src/components/ui/Disclosure.tsx`) to keep primary verdicts, upload dropzones, role selection actions, and active warnings immediately scannable while keeping full model specs, request metadata, unmatched duplicate pairs, structural checks, and full role capabilities 1 click away.
