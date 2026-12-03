# test-SHA-O3: Export completed hashes as JSON

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-O3 |
| Equivalence class | Export completed hashes as JSON |
| Type | Valid action |
| Representative input | Generate one hash, click Export JSON |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-o3-input.txt` | 38 B | JSON downloads and contains file/hash data | JSON produced with file name and hash (saved as sha-o3-actual-export.json) |

## Files

- `sha-o3-input.txt` (38 B)
- `sha-o3-actual-export.json` (actual output)

## Notes

`sha-o3-actual-export.json` is the JSON the page's export code produced for the input file.
