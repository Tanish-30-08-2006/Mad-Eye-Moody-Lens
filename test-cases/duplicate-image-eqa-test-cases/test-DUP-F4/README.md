# test-DUP-F4: Unsupported actual content/format

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-F4 |
| Equivalence class | Unsupported actual content/format |
| Type | Invalid |
| Representative input | PDF or text file renamed `.jpg` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-f4-pdf-renamed.jpg`, `dup-f4-text-renamed.jpg`, `dup-f4-valid-1.jpg`, `dup-f4-valid-2.jpg` | - | File is marked invalid and excluded | `dup-f4-pdf-renamed.jpg` excluded: "Unsupported file format. Only JPG, PNG, and WEBP images are supported."<br>`dup-f4-text-renamed.jpg` excluded: "Unsupported file format. Only JPG, PNG, and WEBP images are supported."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-f4-pdf-renamed.jpg` (13,401 B)
- `dup-f4-text-renamed.jpg` (35 B)
- `dup-f4-valid-1.jpg` (21,079 B)
- `dup-f4-valid-2.jpg` (11,767 B)
- `dup-f4-all-files.zip`: all the test files above in one zip
