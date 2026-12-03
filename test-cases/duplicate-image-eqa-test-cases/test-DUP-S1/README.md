# test-DUP-S1: Non-empty file up to and including 10 MB

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-S1 |
| Equivalence class | Non-empty file up to and including 10 MB |
| Type | Valid |
| Representative input | Small supported image |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-s1-small-1.jpg`, `dup-s1-small-2.jpg` | - | Accepted | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-s1-small-1.jpg` (21,079 B)
- `dup-s1-small-2.jpg` (11,767 B)
- `dup-s1-all-files.zip`: all the test files above in one zip
