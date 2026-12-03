# test-SHA-P4: Hash shorter or longer than 64 characters

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-P4 |
| Equivalence class | Hash shorter or longer than 64 characters |
| Type | Invalid |
| Representative input | 63-character hash |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-p4-63-char-hash.txt` | 63 B | Validation message says exactly 64 characters are required | Rejected: "Hash A must be exactly 64 hexadecimal characters (currently 63)." |

## Files

- `sha-p4-63-char-hash.txt` (63 B)
