# test-SIG-F4: Unknown binary content

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-F4 |
| Equivalence class | Unknown binary content |
| Type | Unknown |
| Representative input | Small random binary file with an unknown extension |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-f4-random.xyz` | 2,048 B | Unknown file type is reported without a false identification | UNKNOWN FORMAT · Unknown Binary / Unrecognized Format |

## Files

- `sig-f4-random.xyz` (2,048 B)
