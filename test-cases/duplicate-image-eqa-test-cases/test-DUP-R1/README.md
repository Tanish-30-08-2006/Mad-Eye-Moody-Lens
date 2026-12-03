# test-DUP-R1: Exact byte-for-byte duplicates

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-R1 |
| Equivalence class | Exact byte-for-byte duplicates |
| Type | Valid result |
| Representative input | Two copies of the same file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-r1-copy-1.jpg`, `dup-r1-copy-2.jpg` | - | Listed together in an exact-duplicate group | 2 valid image(s) compared; exact-duplicate group: dup-r1-copy-1.jpg, dup-r1-copy-2.jpg |

## Files

- `dup-r1-copy-1.jpg` (21,079 B)
- `dup-r1-copy-2.jpg` (21,079 B)
- `dup-r1-all-files.zip`: all the test files above in one zip
