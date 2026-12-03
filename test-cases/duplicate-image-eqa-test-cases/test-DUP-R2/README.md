# test-DUP-R2: Very similar images (pHash distance 0–5)

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-R2 |
| Equivalence class | Very similar images (pHash distance 0–5) |
| Type | Valid result |
| Representative input | Same image with a small visual change |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-r2-brightened.jpg`, `dup-r2-original.jpg` | - | Listed as `very_similar` | 2 valid image(s) compared; listed as very_similar (pHash distance 0) |

## Files

- `dup-r2-brightened.jpg` (21,925 B)
- `dup-r2-original.jpg` (21,079 B)
- `dup-r2-all-files.zip`: all the test files above in one zip
