# Mad-Eye Moody Lens — Extension Copy Changes

All copy updates apply calm, active, plain language (sentences <= 18 words, zero exclamation marks, zero emoji) while preserving every DOM ID, input value, provider option value, and JS test-asserted verdict string.

| File | Original / Prior Draft | Updated Copy | Reason |
| :--- | :--- | :--- | :--- |
| `popup.html` | `Side Panel ↗` / `Mad-Eye LENS` | `Mad-Eye Moody Lens` / `Open side panel` | Clear wordmark and plain action link |
| `popup.html` | `Active Page Scan` / `Scan Page Images` | `Check this page's images.` / `Check this page` | One primary action in plain English |
| `popup.html` | `Detection Provider` / `Scan Interval` | `Detection service` / `Minimum image size` (tucked in `More options`) | Remove jargon from default view |
| `popup.html` | `Audio Forensics` / `Analyze Tab Audio` / `Local CUDA Server` | `Check this tab's audio.` / `Record and check (30 s)` / `On this computer only (127.0.0.1:8765)` | Plain language; preserve underlying values (`auto`, `zerotrue`, `moodylens`, `local`) |
| `popup.html` | `Video Forensics` / `Open Video in Side Panel ↗` | `Check a video.` / `Open video checker` | Consistent `Check` action verb |
| `popup.html` | `Recent Verdicts` | `Recent checks.` / `Clear history` / `Results are stored only on this device.` | Plain caption + concise heading |
| `sidepanel.html` | `Analyse` | `Check` (preserving `data-target="paneAnalyse"` and `data-pane="paneAnalyse"`) | Consistent verb across surfaces |
| `sidepanel.html` | `Analyze Image` / `Analyze Video` | `Check image` / `Check video` | Matches copy style guide |
| `sidepanel.html` | `Auto-Scan Page Images` / `Auto-Scan Web Videos` | `Check images automatically while browsing` / `Check videos automatically while browsing` | Plain switch copy |
| `sidepanel.html` | `Raw JSON response` / Technical metrics | `Details` disclosure + `This is an estimate from pretrained models, not forensic proof.` | Moves raw score, time, JSON, model details out of default view |
| `sidepanel.js` | `Copy Report` / `Copied!` / `● RECORDING` / `● ANALYZING` | `Copy summary` / `Copied` / `Recording` / `Checking` | Removes punctuation & duplicate bullet characters (CSS shape provides indicator); test-asserted verdicts untouched |
| `audio/audio-alert.js` | `⚠️` / `⚡` glyph | `!` / `?` (`font-size: 0` styled via CSS triangle/diamond shape) | Replaces emoji with crisp CSS geometric shapes |
| `options.html` | `Provider Settings & API Configuration` / `01 BitMind Oracle...` / `Custom REST API Connector` | `Settings.` / `01 BitMind` / `02 ZeroTrue` / `03 Mad-Eye Moody Lens server` / `04 Custom connector` / `Privacy` | Matches website accordion rows and plain-English headings (`Advanced:` inner disclosures preserve technical paths in captions) |
