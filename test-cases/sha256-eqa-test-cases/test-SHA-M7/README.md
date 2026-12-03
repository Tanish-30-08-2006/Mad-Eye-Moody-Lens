# test-SHA-M7: Duplicate filenames in manifest

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M7 |
| Equivalence class | Duplicate filenames in manifest |
| Type | Valid with warning |
| Representative input | Two entries named `evidence.txt` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m7-duplicate-filenames.json` | 503 B | Duplicate-filename warning is displayed | Loaded: 2 file(s); warning: "Warning: Manifest contains duplicate file entry "evidence.txt"." |

## Files

- `sha-m7-duplicate-filenames.json` (503 B)
