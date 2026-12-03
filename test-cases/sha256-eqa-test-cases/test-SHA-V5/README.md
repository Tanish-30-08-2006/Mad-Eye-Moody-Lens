# test-SHA-V5: Duplicate filename creates an ambiguous match

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V5 |
| Equivalence class | Duplicate filename creates an ambiguous match |
| Type | Invalid result |
| Representative input | Duplicate name in manifest or uploaded set |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v5-evidence.txt + sha-v5-manifest.json | - | `INVALID` and duplicate warning | sha-v5-evidence.txt: INVALID; warning: duplicate file name |

## Files

- `sha-v5-evidence.txt` (41 B)
- `sha-v5-manifest.json` (517 B)
- `sha-v5-all-files.zip`: all the test files above in one zip
