# test-SHA-V3: Manifest file is not uploaded

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-V3 |
| Equivalence class | Manifest file is not uploaded |
| Type | Valid result |
| Representative input | Omit one expected file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| sha-v3-evidence.txt + sha-v3-manifest.json | - | `MISSING` | sha-v3-evidence.txt: MATCHED; sha-v3-photo.jpg: MISSING |

## Files

- `sha-v3-evidence.txt` (41 B)
- `sha-v3-manifest.json` (520 B)
- `sha-v3-all-files.zip`: all the test files above in one zip
