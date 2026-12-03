# test-SIG-R1: Extension, MIME and detected content agree

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-R1 |
| Equivalence class | Extension, MIME and detected content agree |
| Type | Valid result |
| Representative input | Genuine PNG with `.png` extension and matching browser MIME |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-r1-sample.png` | 19,619 B | Match status and signature details are displayed | MATCH · PNG Image · signature at offset 0 |

## Files

- `sig-r1-sample.png` (19,619 B)
