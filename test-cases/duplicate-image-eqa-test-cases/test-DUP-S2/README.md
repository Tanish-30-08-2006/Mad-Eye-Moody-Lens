# test-DUP-S2: Empty file

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-S2 |
| Equivalence class | Empty file |
| Type | Invalid |
| Representative input | Zero-byte image file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-s2-empty.jpg`, `dup-s2-valid-1.jpg`, `dup-s2-valid-2.jpg` | - | Marked invalid and excluded | `dup-s2-empty.jpg` excluded: "File is empty."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-s2-empty.jpg` (0 B)
- `dup-s2-valid-1.jpg` (21,079 B)
- `dup-s2-valid-2.jpg` (11,767 B)
- `dup-s2-all-files.zip`: all the test files above in one zip
