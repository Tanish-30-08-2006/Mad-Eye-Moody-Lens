# test-DUP-M1: Batch contains invalid files but at least 2 valid files remain

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-M1 |
| Equivalence class | Batch contains invalid files but at least 2 valid files remain |
| Type | Valid batch |
| Representative input | 2 valid images plus 1 corrupt/unsupported file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-m1-corrupted.jpg`, `dup-m1-valid-1.jpg`, `dup-m1-valid-2.jpg` | - | Valid images are compared; invalid file appears in failed-files list | `dup-m1-corrupted.jpg` excluded: "Corrupted or malformed image could not be decoded safely."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-m1-corrupted.jpg` (3,004 B)
- `dup-m1-valid-1.jpg` (21,079 B)
- `dup-m1-valid-2.jpg` (11,767 B)
- `dup-m1-all-files.zip`: all the test files above in one zip
