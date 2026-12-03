# test-SHA-F1: Two files contain identical bytes

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-F1 |
| Equivalence class | Two files contain identical bytes |
| Type | Valid result |
| Representative input | Same file selected as A and B |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-f1-file-a.jpg + sha-f1-file-b.jpg | - | Hashes match | Hashes match |

## Files

- `sha-f1-file-a.jpg` (21,079 B)
- `sha-f1-file-b.jpg` (21,079 B)
- `sha-f1-all-files.zip`: all the test files above in one zip
