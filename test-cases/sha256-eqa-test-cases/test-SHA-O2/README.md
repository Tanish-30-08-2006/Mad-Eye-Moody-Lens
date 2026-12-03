# test-SHA-O2: Export completed hashes as CSV

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-O2 |
| Equivalence class | Export completed hashes as CSV |
| Type | Valid action |
| Representative input | Generate one hash, click Export CSV |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-o2-input.txt` | 38 B | CSV downloads and contains filename and hash | CSV produced with file name and hash (saved as sha-o2-actual-export.csv) |

## Files

- `sha-o2-input.txt` (38 B)
- `sha-o2-actual-export.csv` (actual output)

## Notes

`sha-o2-actual-export.csv` is the CSV the page's export code produced for the input file.
