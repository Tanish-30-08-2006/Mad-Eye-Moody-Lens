# test-SHA-P1: Valid 64-character hexadecimal hash

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-P1 |
| Equivalence class | Valid 64-character hexadecimal hash |
| Type | Valid |
| Representative input | NIST hash for `abc` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-p1-valid-hash.txt` | 64 B | Accepted for comparison | Accepted |

## Files

- `sha-p1-valid-hash.txt` (64 B)

## Notes

Paste the hash from the text file into the Hash A box.
