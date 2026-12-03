# test-SHA-P3: Empty hash field

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-P3 |
| Equivalence class | Empty hash field |
| Type | Invalid |
| Representative input | Leave Hash A empty |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-p3-empty-hash.txt` | 0 B | Validation message says hash cannot be empty | Rejected: "Hash A cannot be empty." |

## Files

- `sha-p3-empty-hash.txt` (0 B)
