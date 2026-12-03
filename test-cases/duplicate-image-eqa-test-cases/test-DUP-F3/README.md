# test-DUP-F3: WEBP image

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-F3 |
| Equivalence class | WEBP image |
| Type | Valid |
| Representative input | A normal `.webp` image |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-f3-image-a.webp`, `dup-f3-image-b.webp` | - | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 36) |

## Files

- `dup-f3-image-a.webp` (18,040 B)
- `dup-f3-image-b.webp` (9,422 B)
- `dup-f3-all-files.zip`: all the test files above in one zip
