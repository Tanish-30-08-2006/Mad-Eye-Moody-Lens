# test-DUP-F2: PNG image

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-F2 |
| Equivalence class | PNG image |
| Type | Valid |
| Representative input | A normal `.png` image |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-f2-image-a.png`, `dup-f2-image-b.png` | - | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 36) |

## Files

- `dup-f2-image-a.png` (113,612 B)
- `dup-f2-image-b.png` (76,400 B)
- `dup-f2-all-files.zip`: all the test files above in one zip
