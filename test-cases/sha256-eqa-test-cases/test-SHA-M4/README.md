# test-SHA-M4: JSON is not an object or has no `files` array

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M4 |
| Equivalence class | JSON is not an object or has no `files` array |
| Type | Invalid |
| Representative input | `[]` or object without `files` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m4-array.json` | 2 B | Manifest is rejected | Rejected: "Manifest must be a valid JSON object." |
| `sha-m4-no-files-array.json` | 54 B | Manifest is rejected | Rejected: "Manifest must contain a 'files' array." |

## Files

- `sha-m4-array.json` (2 B)
- `sha-m4-no-files-array.json` (54 B)
- `sha-m4-all-files.zip`: all the test files above in one zip
