# File Signature Analyzer — Forensic Utility

Client-side digital forensics utility for identifying actual binary file formats via magic bytes and comparing them against user-supplied filename extensions and browser-reported MIME types.

---

## What Are File Signatures?

Most binary file formats begin with (or embed at a known byte offset) a fixed sequence of identifying bytes—commonly called **magic bytes** or a **file signature**. For example:

- PNG files start with `89 50 4E 47 0D 0A 1A 0A` at byte offset `0`.
- JPEG files start with `FF D8 FF`.
- PDF documents start with `25 50 44 46 2D` (`%PDF-`).
- MP4 and other ISO Base Media containers declare an `ftyp` box at byte offset `4`.
- POSIX TAR (`ustar`) archives carry `75 73 74 61 72` at byte offset `257`.

Filename extensions (`.jpg`, `.pdf`) and browser-reported MIME types are metadata labels derived from the filename or operating system registry, and can be renamed or misconfigured without altering the underlying bytes.

---

## How the Analyzer Works

1. **Bounded Local Byte Reads (`File.slice()`):**
   Reads only up to 64 KB from the start of the file (plus up to 1 KB from the tail for JPEG EOI and PDF `%%EOF` checks when inspecting larger files). Nothing is uploaded to any server, and large files never have their full payload loaded into memory.
2. **Signature & Container Matching:**
   Matches exact offset-0 signatures, non-zero-offset signatures (`ftyp` @ +4, `DICM` @ +128, `ustar` @ +257, `CD001` @ +32769), and container sub-identifiers (`RIFF` subtypes, `EBML` DocTypes, `PE\0\0` via `e_lfanew`), falling back to conservative UTF-8 content heuristics only for JSON and XML.
3. **Lightweight Structural Checks:**
   Performs fast header boundary checks (e.g., PNG `IHDR` dimensions, JPEG SOI/EOI markers, RIFF chunk sizes, ISO BMFF `ftyp` box size, TAR block checksum) to catch truncated or malformed headers.
4. **3-Way Forensic Comparison:**
   Cross-checks filename extension, browser MIME type, and detected binary signature to output deterministic status classifications (`MATCH`, `EXTENSION MISMATCH`, `MIME MISMATCH`, `POSSIBLE CONTAINER FORMAT`, `UNKNOWN FORMAT`, `INSUFFICIENT DATA`) with an explicit `EvidenceLevel`.
5. **Hex Viewer Handoff Interface:**
   Exports `buildHexViewerNavigationRequest(file, result)` and `onOpenInHexViewer` props on `FileSignatureAnalyzerPage` so a future Hex Viewer utility can jump directly to `highlightOffset` and `highlightLength`.

---

## Supported Formats

- **Images:** JPEG, PNG, GIF (87a/89a), WebP (RIFF), BMP, TIFF (LE/BE), ICO, AVIF (`ftyp`), HEIF/HEIC (`ftyp`), DICOM (`@ +128`), SVG (XML heuristic)
- **Documents & Containers:** PDF (`@ 0` or preamble offset), ZIP / ZIP-based containers (DOCX, XLSX, PPTX, ODT, ODS, ODP, EPUB, JAR, APK), RAR (RAR4/RAR5), 7-Zip, GZIP, POSIX TAR (`ustar @ +257`), OLE2 Compound Files (DOC, XLS, PPT, MSI, MSG), ISO 9660 (`CD001 @ +32769`)
- **Audio:** MP3 (ID3v2 / MPEG frame sync), WAV (RIFF), FLAC, OGG (Vorbis/Opus/Theora hints), M4A (ISO BMFF)
- **Video:** MP4 (ISO BMFF), QuickTime MOV (`ftyp qt  `), AVI (RIFF), WebM / Matroska MKV (EBML), MPEG-PS, MPEG-TS (188-byte stride)
- **Executables & Structured Text:** Windows PE / DOS MZ, ELF, JSON (content heuristic), XML (content heuristic)

---

## Mismatch Identification

A mismatch occurs when the detected binary header contradicts metadata:

- **Extension Mismatch:** Example—`invoice.jpg` (`image/jpeg`) whose binary header starts with `50 4B 03 04` (ZIP container).
- **MIME Mismatch:** Example—`diagram.png` with a valid PNG binary header where the browser reports `image/jpeg`.
- **Possible Container Format:** Example—`contract.docx` with a `PK\x03\x04` header; classified conservatively because ZIP containers wrap OOXML, ODF, JAR, and APK formats and full central-directory verification is outside lightweight inspection.

> **Important:** A format mismatch is a **structural inconsistency**, not a malware verdict. Similarly, a **matching signature does not prove a file is safe or uncorrupted**—polyglot payloads, embedded exploits, or trailing data can still exist after valid header bytes.

---

## Known Limitations

- Inspects bounded header/tail slices only; does not perform full decompression, central-directory traversal, or full media decoding.
- Text formats (JSON, XML, SVG) have no fixed binary magic bytes and rely on UTF-8 prefix heuristics.
- Some proprietary or obfuscated formats will intentionally resolve to `UNKNOWN FORMAT`.

---

## Running Tests

From `functional-ui-models-backend/frontend`:

```bash
npm test
npm run typecheck
npm run build
```
