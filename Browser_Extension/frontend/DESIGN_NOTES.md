# Mad-Eye Moody Lens — Extension Design Notes

## 1. Authoritative Design Source
- **Approved merged website:** `functional-ui-models-backend/frontend/`
  - Tokens: `src/design/tokens.css`, `src/design/fonts.css`, `src/design/base.css`, `src/design/components.css`, `src/styles.css`, `index.html`.
- **Self-hosted `.woff2` font files** (`Browser_Extension/frontend/assets/fonts/` — zero external requests):
  - **Display (`--font-display`):** `Plus Jakarta Sans`, weight `600` (with `700` loaded for `.verdict` & brand monogram). Tracking `-0.03em` on screen titles, `-0.02em` on section titles and wordmarks.
  - **Body & UI (`--font-sans`):** `Inter`, weights `400` (body copy), `500` (controls, labels, tabs, buttons), `600` (key emphasis / `strong`).
  - **Technical values (`--font-mono`):** `IBM Plex Mono`, weights `400` and `500`, paired with `font-variant-numeric: tabular-nums` and scoped to `Details` disclosures & numbered settings indexes (`01`–`04`).
- **Live external inspection status:** Live Chrome DevTools inspection of `https://kwezy.com` remains blocked (`DevToolsActivePort` missing in this environment), matching `functional-ui-models-backend/frontend/src/design/DESIGN_NOTES.md`. All palette, typography, button, field, hairline, and interaction decisions come directly from the merged website source code and the user-approved mockups (`visual_approval_mockups.md`).

## 2. Exact Website Token Parity & Extension Adaptations
| Token / Pattern | Value | Role & Adaptation |
| :--- | :--- | :--- |
| `--paper` / `--paper-soft` | `#f4f4f1` / `#ecece8` | Warm off-white ground matching the website. |
| `--ink` / `--ink-soft` | `#0d0d12` / `#6b6b6b` | Deep ink (`--ink`) + accessible muted copy (`#6b6b6b`, ~4.85:1 contrast on `#f4f4f1`, passing WCAG AA `>= 4.5:1`). |
| `--ink-faint` | `#9a9a96` | Reserved strictly for non-text accents and input placeholders; visible captions use `#6b6b6b`. |
| `--hairline` | `#dcdcd6` | `1px` dividers between sections, tabs, and accordion rows. |
| `--blue` / `--blue-hover` / `--blue-soft` | `#0a33b5` / `#082a96` / `#8a9bd0` | Cobalt primary CTA, active tab underlines, links, and focus outlines (`2px solid #0a33b5`, `2px` offset). |
| `--field-bg` / `--field-border` | `#ffffff` / `#dcdcd6` | Elevated white inputs (`36px` height, `8px` radius) and dropzones (`12px` radius) adapted from desktop `14px`/`24px` to fit `320px–360px` panes without clipping. |
| `--real` / `--real-bg` | `#2f6b4f` / `#e6efe9` | Authentic verdict + paired CSS circle shape (`●`). Lightens to `#73c69c` inside dark `--ink` hover rows (`#0d0d12`) to maintain contrast. |
| `--uncertain` / `--uncertain-bg` | `#7c5c12` / `#f3ecd9` | Inconclusive / setup-needed state + paired CSS diamond/triangle shape (`▲`/`◆`). Lightens to `#e4be66` on dark hover rows. |
| `--fake` / `--fake-bg` | `#a33a2a` / `#f3dfdb` | Likely AI-generated / error state + paired CSS triangle shape (`▲`). |
| **Type Scale (Extension Maximums)** | Wordmark `14px/1.2`, Popup title `18px/1.15`, Side panel title `20px/1.15`, Options title `24px/1.15`, Verdict `16px/1.2`, Body `13px/1.5`, Label `12px/1.3`, Caption `11.5px/1.45`, Eyebrow `10.5px/1` (`0.16em` uppercase) | Scaled proportionally from desktop `40–84px` / `16px` down to compact extension footprints. |
| **Overlay & Alert Isolation** | System UI stack in `overlay.css` and `audio/audio-alert.css` | Host pages cannot read extension `.woff2` fonts without altering `manifest.json` (`web_accessible_resources` is untouched). |

## 3. Motion & Reduced-Motion Contract
- Transitions use `160ms cubic-bezier(0.22, 1, 0.36, 1)` wrapped inside `@media (prefers-reduced-motion: no-preference)`.
- Under `@media (prefers-reduced-motion: reduce)`, animations and transitions are suppressed while preserving immediate state feedback.
