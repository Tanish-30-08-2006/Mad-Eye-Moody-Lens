# Mad-Eye Moody Lens — Chrome Extension Redesign Report

## 1. Summary of Final Design Decisions
- **Authoritative Visual System:** Adopted the merged website's design tokens and self-hosted fonts from `functional-ui-models-backend/frontend/` (`Plus Jakarta Sans` weight `600` for headings, `Inter` `400`/`500`/`600` for body and controls, `IBM Plex Mono` `400`/`500` inside `Details` and row indexes).
- **Color & Shape Grammar:** Warm off-white ground (`#f4f4f1`), deep ink (`#0d0d12`), accessible secondary ink (`#6b6b6b`), `1px` hairlines (`#dcdcd6`), cobalt primary actions (`#0a33b5` / hover `#082a96`), white fields (`#ffffff`), and semantic verdicts with paired CSS geometric shapes (`●` Likely authentic, `▲` Likely AI-generated, `◆` Uncertain, `■` Off).
- **Compact Information Architecture:**
  - **Popup (`360px`):** Streamlined `Image / Audio / Video` underline navigation, one pill primary action (`#scanNow`, `#btnPlaybackCapture`, `#btnOpenVideoSidepanel`), `32×18` accessible auto-scan switch styling (`#toggleScan`, `#toggleVideoScan`), `More options` / `Details` disclosures, and secondary `Check · Recent · Settings` navigation in the quiet footer.
  - **Side Panel (`320px–500px` fluid):** Sticky header + `Check / History / Settings` + `Image / Audio / Video`, white `12px`-radius dropzones, soft `8px`-radius fields, unified Result card showing Verdict shape+label, Confidence, plain Assessment, and active `#provenancePanel` upfront while collapsing raw metrics, timestamps, and JSON (`#raw`) behind `Details`.
  - **Options (`640px` centered):** Clean hairline accordion rows (`01 BitMind`, `02 ZeroTrue`, `03 Mad-Eye Moody Lens server`, `04 Custom connector`) with dark `--ink` hover row inversion and inner **Advanced** accordions for Custom REST request/response mapping.
  - **Overlays & Audio Alert:** `22px` flat paper badges with `1px` borders and CSS 6px geometric indicators; floating warm-paper audio alert with table breakdown and text `Dismiss` button.

---

## 2. Changed & Added File Inventory
**Modified inside `Browser_Extension/frontend/`:**
- `Browser_Extension/frontend/popup.html` & `Browser_Extension/frontend/popup.css`
- `Browser_Extension/frontend/sidepanel.html` & `Browser_Extension/frontend/sidepanel.css`
- `Browser_Extension/frontend/sidepanel.js` (strictly presentation-only label cleanups: `Copy Report` -> `Copy summary`, `Copied!` -> `Copied`, `● RECORDING` -> `Recording`, `● ANALYZING` -> `Checking`)
- `Browser_Extension/frontend/options.html` & `Browser_Extension/frontend/options.css`
- `Browser_Extension/frontend/overlay.css`
- `Browser_Extension/frontend/provenance/provenance.css`
- `Browser_Extension/frontend/audio/audio-alert.css`

**Added inside `Browser_Extension/frontend/` & `docs/redesign/extension/`:**
- `Browser_Extension/frontend/theme.css`
- `Browser_Extension/frontend/DESIGN_NOTES.md`
- `Browser_Extension/frontend/COPY.md`
- `docs/redesign/extension/baseline.txt`
- `docs/redesign/extension/dom-contract.json`
- `docs/redesign/extension/check-dom-contract.mjs`
- `docs/redesign/extension/screenshots/before_*.png` & `after_*.png`
- `docs/redesign/extension/REPORT.md`

### Protected Files Confirmation
`git diff --stat` confirms **0 changes** in:
- `Browser_Extension/manifest.json`
- `Browser_Extension/backend/**`
- `Browser_Extension/frontend/content.js`
- `Browser_Extension/frontend/provenance/vendor/**`
- `Browser_Extension/frontend/popup.js`, `Browser_Extension/frontend/options.js`
- `Browser_Extension/frontend/*.mjs`
- `functional-ui-models-backend/**` (website frontend & backend)

---

## 3. Automated Test & Verification Results

| Check | Result | Notes |
| :--- | :--- | :--- |
| `node docs/redesign/extension/check-dom-contract.mjs` | **PASS (exit 0)** | All baseline IDs, tag types, `role`/`aria-selected`, `data-target`/`data-sub`/`data-pane`, `#imageBatch`, `#videoEvidence`, and single `#provenancePanel` verified. |
| `cd Browser_Extension/backend && node --test tests/*.test.mjs` | **173 passed, 0 failed, 5 skipped** (`178` total) | Exact match with `baseline.txt`. The 5 skipped cases are `e2e-server.test.mjs` (require live `MML_E2E_URL`). |
| `node --test Browser_Extension/tests/provider-engine.test.cjs` | **13 passed, 0 failed** | Exact match with `baseline.txt`. |
| Policy Grep Checks (`*.html`, `*.css`, UI JS) | **PASS** | `linear-gradient`: `0`; external font/CDN `@import`: `0`; emoji chars: `0`; popup/sidepanel max heading <= `20px`, options `24px`. |
| Headless Chrome Typography & Overflow Check (`360`, `320`, `400`, `500`, `480`, `1280`) | **PASS** | `Plus Jakarta Sans` (`600`) & `Inter` (`400`) loaded locally (`document.fonts.check` = `true`); `scrollWidth <= clientWidth` across all 6 tested widths (`noHorizOverflow: true`). |

---

## 4. Before & After Screenshot Evidence (`docs/redesign/extension/screenshots/`)
- **Popup (`360px`):** `before_popup.png` vs `after_popup.png`
- **Side Panel (`320px`, `400px`, `500px`):** `before_sidepanel.png` vs `after_sidepanel_320.png`, `after_sidepanel.png`, `after_sidepanel_500.png`
- **Options (`480px`, `720px`, `1280px`):** `before_options.png` vs `after_options_480.png`, `after_options_720.png`, `after_options.png`
- **Overlays & Audio Alert (light & dark grounds):** `after_overlays.png`

---

## 5. Manual & Live Extension Verification Status

- **Verified via headless Chrome rendering:** Visual layout, local `.woff2` font loading (`Plus Jakarta Sans` + `Inter`), color tokens, switch rendering, dark hover rules, narrow-width overflow (`320px`–`1280px`), and light/dark overlay badge legibility.
- **NOT VERIFIED in live unpacked Chrome runtime (`BLOCKED` — `DevToolsActivePort` / live `chrome://extensions` service worker runtime unavailable here):**
  - Live Chrome service worker console (`chrome.runtime.sendMessage`, `chrome.storage.local`, context menus, `activeTab` capture, host permission prompts).
  - Live interactive tab switching & form state persistence in popup/side panel/options, live BitMind/ZeroTrue/MoodyLens/Custom REST network calls, C2PA runtime image inspection, and real-page audio alert injection.
  - Automated axe-core accessibility audit and live keyboard Tab/Arrow-key traversal across open modals/accordions.

---

## 6. Issues Caught & Fixed During Implementation
1. **Popup `#bitmindSettingsCard` / `#zeroTrueSettingsCard` DOM tags:** Preserved as `<div>` wrappers around inner `<details>` accordions so JS `.scrollIntoView()` and `dom-contract.json` pass.
2. **Popup invalid `<select>` values:** Restored `thresholdSelect` (`standard`, `large`, `xlarge`), `providerSelect` (`bitmind`, `zerotrue`, `moodylens`, `custom`), `videoProviderSelect` (`bitmind`, `zerotrue`, `moodylens`, `custom`), and `audioEngineSelect` (`auto`, `zerotrue`, `moodylens`, `local`) to match `background.js` allowed enums.
3. **Side panel main tab attribute & `320px` column flex bug:** Restored `data-target="paneAnalyse|paneHistory|paneSettings"` required by `sidepanel.js:29,70` (while retaining `data-pane` for contract parity) and fixed `@media (max-width: 340px) .actions > .pill-cta { flex: none; }` so the `320px` pill CTA does not stretch vertically.
