# test-SIG-S3: Misleading signature-like bytes inside file content

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-S3 |
| Equivalence class | Misleading signature-like bytes inside file content |
| Type | Invalid match |
| Representative input | Ordinary file containing `ftyp` only in the middle of its payload |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-s3-ftyp-in-middle.txt` | 898 B | No false MP4 identification | UNKNOWN FORMAT · Unknown Binary / Unrecognized Format |

## Files

- `sig-s3-ftyp-in-middle.txt` (898 B)
