# test-DUP-M2: Fewer than 2 valid files remain after validation

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-M2 |
| Equivalence class | Fewer than 2 valid files remain after validation |
| Type | Invalid batch |
| Representative input | 1 valid image plus 1 invalid file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-m2-text-renamed.jpg`, `dup-m2-valid.jpg` | - | Comparison is rejected because 2 valid images are required | Batch rejected: "At least 2 valid images are required to perform comparison. 1 file(s) failed validation." |

## Files

- `dup-m2-text-renamed.jpg` (35 B)
- `dup-m2-valid.jpg` (21,079 B)
- `dup-m2-all-files.zip`: all the test files above in one zip
