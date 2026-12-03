# test-SHA-P2: Valid hash with uppercase letters, spaces around it, or `0x` prefix

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-P2 |
| Equivalence class | Valid hash with uppercase letters, spaces around it, or `0x` prefix |
| Type | Valid |
| Representative input | `0x` plus uppercase valid hash |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-p2-0x-uppercase-hash.txt` | 70 B | Normalized and accepted | Accepted after normalising (0x removed, lower case) |

## Files

- `sha-p2-0x-uppercase-hash.txt` (70 B)
