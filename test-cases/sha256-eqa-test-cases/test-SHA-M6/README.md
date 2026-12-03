# test-SHA-M6: Manifest entry has missing filename or invalid/missing hash

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M6 |
| Equivalence class | Manifest entry has missing filename or invalid/missing hash |
| Type | Invalid |
| Representative input | Entry with blank filename or short hash |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m6-blank-filename.json` | 345 B | Manifest is rejected | Rejected: "Entry 1 is missing a valid 'filename'." |
| `sha-m6-short-hash.json` | 333 B | Manifest is rejected | Rejected: "Entry "evidence.txt" has an invalid SHA-256 hash (must be 64 hexadecimal characters)." |

## Files

- `sha-m6-blank-filename.json` (345 B)
- `sha-m6-short-hash.json` (333 B)
- `sha-m6-all-files.zip`: all the test files above in one zip
