# test-HEX-L1: File loading: Open a normal file (PNG, PDF, or TXT)

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-L1 |
| Equivalence class | File loading: Open a normal file (PNG, PDF, or TXT) |
| Type | File loading |
| Representative input | Open a normal file (PNG, PDF, or TXT) |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-l1-sample.pdf` | 13,401 B | File opens and its bytes are displayed in hexadecimal and ASCII | Opened; first bytes 25 50 44 46 2D 31 2E 34 · "%PDF-1.4" |
| `hex-l1-sample.png` | 19,619 B | File opens and its bytes are displayed in hexadecimal and ASCII | Opened; first bytes 89 50 4E 47 0D 0A 1A 0A · ".PNG...." |
| `hex-l1-sample.txt` | 58 B | File opens and its bytes are displayed in hexadecimal and ASCII | Opened; first bytes 48 65 78 20 76 69 65 77 · "Hex view" |

## Files

- `hex-l1-sample.pdf` (13,401 B)
- `hex-l1-sample.png` (19,619 B)
- `hex-l1-sample.txt` (58 B)
- `hex-l1-all-files.zip`: all the test files above in one zip
