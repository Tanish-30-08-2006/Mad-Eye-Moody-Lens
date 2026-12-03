# Hexadecimal File Viewer — Forensic Utility

Read-only browser utility for inspecting raw binary files in synchronized **byte offset**, **hexadecimal**, and **ASCII** columns.

---

## What Is Hexadecimal Representation?

Every digital file is stored as a sequence of bytes (`0` to `255`). Because raw binary (`00000000`–`11111111`) is verbose and raw text omits non-printable control bytes, digital forensics tools display each byte as a two-digit **hexadecimal** value (`00`–`FF`):

```text
Offset    00 01 02 03 04 05 06 07  08 09 0A 0B 0C 0D 0E 0F  ASCII
00000000  FF D8 FF E0 00 10 4A 46  49 46 00 01 01 00 00 01  ......JFIF......
```

- **Offset (`00000000`):** Byte index from the start of the file in hexadecimal.
- **Hex Bytes (`FF D8 ...`):** Exact raw byte values in uppercase base-16.
- **ASCII (`......JFIF......`):** Printable ASCII bytes (`0x20`–`0x7E`) rendered literally; all control or high bytes render as `.`.

---

## How Bytes Are Read & Large-File Handling

To keep large videos, archives, and disk images responsive:

- Only a **4 KB visible window** (`DEFAULT_WINDOW_BYTES = 4096`, capped at `16 KB`) is read via `File.slice(start, end)` at any time.
- Row widths of **8, 16, or 32 bytes/row** can be toggled without reloading the entire file into memory.
- Navigation supports **First / Prev Page / Next Page / Last**, **Hex** (`0x100` or `100`) and **Decimal** offset jumps, and **Arrow / Shift+Arrow** keyboard byte stepping.
- Selection copies are bounded at **64 KB** (`MAX_COPY_SELECTION_BYTES = 65536`).
- Total file inspection size is guarded at **2 GB** (`MAX_HEX_FILE_BYTES`).

---

## Binary Search

- **HEX Bytes:** Validates uppercase/lowercase hex pairs (`FF D8 FF E0`, spaces and `0x` prefixes allowed).
- **ASCII Text:** Case-insensitive ASCII matching.
- **Boundary Safety:** Searches stream in **256 KB** `File.slice()` chunks (`SEARCH_CHUNK_BYTES = 262144`) with an exact `(patternLength - 1)` tail overlap so matches straddling chunk boundaries are caught without duplication.
- **Limits & Cancellation:** Queries are capped at **128 bytes** (`MAX_SEARCH_QUERY_BYTES`), match collection stops at **1,000 matches** (`MAX_SEARCH_MATCHES`), scan range is capped at **256 MB** (`MAX_SEARCH_SCAN_BYTES`), and active searches can be cancelled via `AbortController` (or superseded by a newer search or file change).

---

## File Signature Analyzer Integration & Highlighting

When launched via **Open in Hex Viewer** from the **File Signature Analyzer**, the viewer receives the original `File` along with the detected format name, signature offset, length, and evidence summary. It opens directly at the aligned byte window containing `highlightOffset` and highlights those exact bytes.

- Opening the **Hex Viewer** independently via navigation uses **Raw Binary Mode** without making unverified file-type claims.
- A highlighted signature confirms only that those bytes appear at that offset—it does **not** certify file safety, integrity, or authenticity.

---

## Privacy & Read-Only Guarantees

- Files stay strictly inside browser memory (`File.slice()` / `Uint8Array`); nothing is uploaded, modified, executed, or persisted.
- Uploaded bytes are never parsed or injected as HTML.

---

## Running Tests

From `functional-ui-models-backend/frontend`:

```bash
npm test
npm run typecheck
npm run build
```
