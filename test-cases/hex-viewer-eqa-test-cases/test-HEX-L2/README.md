# test-HEX-L2: File loading: Open an empty file

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-L2 |
| Equivalence class | File loading: Open an empty file |
| Type | File loading |
| Representative input | Open an empty file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-l2-empty.bin` | 0 B | Viewer handles it without crashing and shows an appropriate empty state | Opened without crashing; 0 bytes shown; offset box says "File is empty (0 bytes); no byte offset is valid." |

## Files

- `hex-l2-empty.bin` (0 B)
