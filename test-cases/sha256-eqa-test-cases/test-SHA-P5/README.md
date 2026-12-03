# test-SHA-P5: 64 characters containing non-hex characters

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-P5 |
| Equivalence class | 64 characters containing non-hex characters |
| Type | Invalid |
| Representative input | 63 hex characters plus `z` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-p5-non-hex-hash.txt` | 64 B | Validation message says only hexadecimal characters are allowed | Rejected: "Hash A contains invalid characters (z). Only 0-9 and a-f are permitted." |

## Files

- `sha-p5-non-hex-hash.txt` (64 B)
