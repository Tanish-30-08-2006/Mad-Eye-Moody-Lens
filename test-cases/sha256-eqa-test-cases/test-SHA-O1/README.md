# test-SHA-O1: File with known content

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-O1 |
| Equivalence class | File with known content |
| Type | Valid |
| Representative input | Text file containing `abc` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-o1-abc.txt` | 3 B | Hash equals the known SHA-256 value for `abc` | Hash matches the known value for 'abc' |

## Files

- `sha-o1-abc.txt` (3 B)
