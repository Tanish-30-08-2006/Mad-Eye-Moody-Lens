# test-SHA-V4: Uploaded file is not listed in manifest

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V4 |
| Equivalence class | Uploaded file is not listed in manifest |
| Type | Valid result |
| Representative input | Add an extra file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v4-evidence.txt + sha-v4-extra-file.txt + sha-v4-manifest.json | - | `UNEXPECTED` | sha-v4-evidence.txt: MATCHED; sha-v4-extra-file.txt: UNEXPECTED |

## Files

- `sha-v4-evidence.txt` (41 B)
- `sha-v4-extra-file.txt` (41 B)
- `sha-v4-manifest.json` (364 B)
- `sha-v4-all-files.zip`: all the test files above in one zip
