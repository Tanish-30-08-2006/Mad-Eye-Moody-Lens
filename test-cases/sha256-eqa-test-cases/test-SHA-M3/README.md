# test-SHA-M3: Malformed JSON

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M3 |
| Equivalence class | Malformed JSON |
| Type | Invalid |
| Representative input | `{bad json` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m3-malformed.json` | 9 B | Parse error is displayed | Rejected: "Malformed JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)" |

## Files

- `sha-m3-malformed.json` (9 B)
