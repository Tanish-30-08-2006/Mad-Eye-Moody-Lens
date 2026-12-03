# test-SIG-S4: Truncated or structurally malformed container

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-S4 |
| Equivalence class | Truncated or structurally malformed container |
| Type | Invalid |
| Representative input | Truncated PNG/MP4 header or malformed ZIP structure |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-s4-malformed.zip` | 404 B | Reported as insufficient/invalid; not accepted as a valid structured file | MATCH · ZIP / ZIP-Based Container · signature at offset 0 · warning: the ZIP's internal structure is broken |
| `sig-s4-truncated-header.mp4` | 10 B | Reported as insufficient/invalid; not accepted as a valid structured file | INSUFFICIENT DATA · Insufficient Data / Truncated Header · warning: the MP4 header is cut off |
| `sig-s4-truncated-header.png` | 12 B | Reported as insufficient/invalid; not accepted as a valid structured file | MATCH · PNG Image · signature at offset 0 · warning: the file is cut off before the full PNG header |

## Files

- `sig-s4-malformed.zip` (404 B)
- `sig-s4-truncated-header.mp4` (10 B)
- `sig-s4-truncated-header.png` (12 B)
- `sig-s4-all-files.zip`: all the test files above in one zip

## Notes

Only the MP4 is reported as INSUFFICIENT DATA. The cut-off PNG and the broken ZIP are still identified by their first bytes, with a structure warning shown.
