# test-DUP-S4: Total batch size up to and including 200 MB

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-S4 |
| Equivalence class | Total batch size up to and including 200 MB |
| Type | Valid |
| Representative input | Small files whose combined size is below 200 MB |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-s4-image-1.jpg`, `dup-s4-image-2.jpg`, `dup-s4-image-3.jpg` | - | Batch can be processed | 3 valid image(s) compared; 3 pair(s) under no strong matches (pHash distance 34, 36, 32) |

## Files

- `dup-s4-image-1.jpg` (21,079 B)
- `dup-s4-image-2.jpg` (11,767 B)
- `dup-s4-image-3.jpg` (22,535 B)
- `dup-s4-all-files.zip`: all the test files above in one zip
