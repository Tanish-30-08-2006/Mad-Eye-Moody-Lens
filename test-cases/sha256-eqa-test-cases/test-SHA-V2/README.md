# test-SHA-V2: Filename exists but file content/hash differs

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V2 |
| Equivalence class | Filename exists but file content/hash differs |
| Type | Valid result |
| Representative input | Edit the file after creating the manifest |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v2-evidence.txt + sha-v2-manifest.json | - | `MODIFIED` | sha-v2-evidence.txt: MODIFIED |

## Files

- `sha-v2-evidence.txt` (41 B)
- `sha-v2-manifest.json` (364 B)
- `sha-v2-all-files.zip`: all the test files above in one zip
