# test-SHA-V1: Uploaded file name and hash match manifest

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V1 |
| Equivalence class | Uploaded file name and hash match manifest |
| Type | Valid result |
| Representative input | Original file listed in manifest |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v1-evidence.txt + sha-v1-manifest.json | - | `MATCHED` | sha-v1-evidence.txt: MATCHED |

## Files

- `sha-v1-evidence.txt` (41 B)
- `sha-v1-manifest.json` (364 B)
- `sha-v1-all-files.zip`: all the test files above in one zip
