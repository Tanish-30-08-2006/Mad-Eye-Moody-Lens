# test-DUP-I1: Valid, decodable image within pixel limit

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-I1 |
| Equivalence class | Valid, decodable image within pixel limit |
| Type | Valid |
| Representative input | Normal image that opens correctly |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-i1-image-1.jpg`, `dup-i1-image-2.jpg` | - | Image is fingerprinted and compared | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-i1-image-1.jpg` (21,079 B)
- `dup-i1-image-2.jpg` (11,767 B)
- `dup-i1-all-files.zip`: all the test files above in one zip
