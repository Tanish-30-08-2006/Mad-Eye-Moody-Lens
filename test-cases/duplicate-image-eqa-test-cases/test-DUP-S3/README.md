# test-DUP-S3: File larger than 10 MB

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-S3 |
| Equivalence class | File larger than 10 MB |
| Type | Invalid |
| Representative input | Supported image over 10 MB |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-s3-over-10mb.jpg`, `dup-s3-valid-1.jpg`, `dup-s3-valid-2.jpg` | - | Marked invalid and excluded | `dup-s3-over-10mb.jpg` excluded: "File size (12.1 MB) exceeds 10 MB limit."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |

## Files

- `dup-s3-over-10mb.jpg` (12.14 MB)
- `dup-s3-valid-1.jpg` (21,079 B)
- `dup-s3-valid-2.jpg` (11,767 B)
- `dup-s3-all-files.zip`: all the test files above in one zip
