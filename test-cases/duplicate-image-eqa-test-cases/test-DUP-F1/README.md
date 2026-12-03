# test-DUP-F1: JPG/JPEG image

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-F1 |
| Equivalence class | JPG/JPEG image |
| Type | Valid |
| Representative input | A normal `.jpg` image |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-f1-image-a.jpg`, `dup-f1-image-b.jpeg` | - | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-f1-image-a.jpg` (21,079 B)
- `dup-f1-image-b.jpeg` (11,767 B)
- `dup-f1-all-files.zip`: all the test files above in one zip
