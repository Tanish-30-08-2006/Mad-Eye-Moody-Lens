# test-SIG-F5: Empty or insufficient signature bytes

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-F5 |
| Equivalence class | Empty or insufficient signature bytes |
| Type | Invalid / insufficient data |
| Representative input | Zero-byte file or truncated signature header |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-f5-empty.bin` | 0 B | `INSUFFICIENT DATA` is reported | INSUFFICIENT DATA · Insufficient Data (Empty File) |
| `sig-f5-truncated-header.png` | 3 B | `INSUFFICIENT DATA` is reported | INSUFFICIENT DATA · Insufficient Data / Truncated Header |

## Files

- `sig-f5-empty.bin` (0 B)
- `sig-f5-truncated-header.png` (3 B)
- `sig-f5-all-files.zip`: all the test files above in one zip
