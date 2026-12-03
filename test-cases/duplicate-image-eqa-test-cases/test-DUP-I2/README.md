# test-DUP-I2: Corrupted or malformed image

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-I2 |
| Equivalence class | Corrupted or malformed image |
| Type | Invalid |
| Representative input | Truncated/corrupt image file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-i2-corrupted.jpg`, `dup-i2-valid-1.jpg`, `dup-i2-valid-2.jpg` | - | Marked invalid and excluded | `dup-i2-corrupted.jpg` excluded: "Corrupted or malformed image could not be decoded safely."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-i2-corrupted.jpg` (3,004 B)
- `dup-i2-valid-1.jpg` (21,079 B)
- `dup-i2-valid-2.jpg` (11,767 B)
- `dup-i2-all-files.zip`: all the test files above in one zip
