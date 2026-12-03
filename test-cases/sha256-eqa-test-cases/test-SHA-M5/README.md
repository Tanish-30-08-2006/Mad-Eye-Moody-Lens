# test-SHA-M5: Unsupported schema version

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M5 |
| Equivalence class | Unsupported schema version |
| Type | Invalid |
| Representative input | `schemaVersion: "2.0"` |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m5-schema-2.0.json` | 357 B | Unsupported-version error is displayed | Rejected: "Unsupported schema version: "2.0". Expected "1.0" or "1.0.0"." |

## Files

- `sha-m5-schema-2.0.json` (357 B)
