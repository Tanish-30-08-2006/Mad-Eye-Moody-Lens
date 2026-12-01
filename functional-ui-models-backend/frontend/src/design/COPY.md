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

*(Home sections and forensic tool view copy updates will be appended in Phases 2 and 3.)*
