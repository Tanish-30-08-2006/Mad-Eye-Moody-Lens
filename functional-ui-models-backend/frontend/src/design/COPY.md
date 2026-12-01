# Mad-Eye Moody Lens — Copy Deck

Editorial guidelines applied across the web app:
- Formal, restrained studio tone. Short direct sentences, concrete nouns, British spelling (`analyse`, `licence`).
- Avoid AI hype clichés, exclamation marks, emojis as UI icons, unsubstantiated accuracy claims, and rhetorical-question headlines.
- Preserve all backend-returned verdict/error strings, `config/models.ts` labels, and non-commercial / coursework caveats verbatim.

## Foundations Phase Changes
| Location | Before | After |
| --- | --- | --- |
| `index.html` (`<meta name="description">`) | `Mad-Eye Moody Lens — probabilistic detection of AI-generated images, face deepfakes and synthetic speech.` | `Mad-Eye Moody Lens estimates whether images, audio clips and video were AI-generated or manipulated using pretrained models.` |
| `ToolSubnav.tsx` links | Inline pill buttons (`← Back to Deepfake Analyser`, `Image Metadata & EXIF Viewer`, `SHA-256 Generator & Comparator`, etc.) | Shared hairline text-link bar (`← Analyser`, `Duplicate Image Detector`, `SHA-256`, `EXIF`, `File Signature`, `Hex Viewer`) |

## Phase 2–4 Changes
| Location | Before | After |
| --- | --- | --- |
| `Hero.tsx` | Static serif hero heading + inline environment subtitle | `"Constant vigilance for [images./voices./videos.]"` rotating every 2.8s in `--blue-soft` with concise status bar and square primary/secondary buttons |
| `HomeSections.tsx` | Absent from landing flow | Added `DetectorsAndTools` (8 tool/detector rows), `WhoItsFor` (4 stakeholder cards), `FaqSection` (6 direct technical Q&As), and `GetStartedSection` (dark callout band) |
| `StakeholderModal.tsx` / `StakeholderWorkspace.tsx` / `ExternalProviderModal.tsx` | Emoji icons & decorative cards | Restrained copy paired with monochrome SVG icons and explicit authentication/provider status tags |
| `DuplicateDetector.tsx` | Local-only wording over backend comparison | Clarified that duplicate hashing & comparison run on the configured backend instance without persisting files beyond the request |
| Forensic utilities (`sha256`, `exif-viewer`, `file-signature-analyzer`, `hex-viewer`) | Checkmark/warning emojis (`✓`, `⚠️`, `🛡️`) and mixed button wording | Replaced emoji markers with monochrome SVG icons, `<VerdictBadge>` status indicators, and consistent concise button copy |

## Application-Wide Density & Emphasis Pass
- **`Hero.tsx`:** Restored `"Verify reality before you believe it."` H1 paired with `"Detection for [images./voices./videos.]"` rotating kicker and bolded key warning/status phrases (**Backend offline.**, **and get a clear answer when the evidence is inconclusive.**).
- **Bold emphasis (`strong, b`):** Mapped bold emphasis cleanly to `600` weight (`inter-600.woff2`) and `--ink` color across privacy notices (**Runs entirely in your browser.**, **Your files never leave this device.**, **Your API key remains in this browser**), limitations (**Important limitation:**, **Non-commercial coursework only.**), and forensic findings (**Potential format mismatch:**).
- **Progressive disclosure (`<Disclosure>`):** Moved secondary technical data into expandable sections in `StakeholderModal`, `StakeholderWorkspace`, `ExternalProviderModal`, `Analyser`, `ResultCard`, `ExternalResultCard`, `ModelStats`, `Limitations`, `DuplicateDetector`, `MetadataWarnings`, `SignatureDetails`, and `SignatureWarnings`.
