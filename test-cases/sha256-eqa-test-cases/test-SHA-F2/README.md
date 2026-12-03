# test-SHA-F2: Two files have different bytes

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-F2 |
| Equivalence class | Two files have different bytes |
| Type | Valid result |
| Representative input | Original file and a changed copy |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-f2-changed-copy.txt + sha-f2-original.txt | - | Hashes do not match | Hashes do not match |

## Files

- `sha-f2-changed-copy.txt` (32 B)
- `sha-f2-original.txt` (32 B)
- `sha-f2-all-files.zip`: all the test files above in one zip
