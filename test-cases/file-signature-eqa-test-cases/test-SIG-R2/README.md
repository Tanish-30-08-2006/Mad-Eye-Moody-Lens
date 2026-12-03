# test-SIG-R2: Extension or MIME conflicts with detected content

Source: `docs/eqa-analysis/file-signature-analyzer-eqa.md`

| Field | Value |
|---|---|
| EC ID | SIG-R2 |
| Equivalence class | Extension or MIME conflicts with detected content |
| Type | Valid warning |
| Representative input | PNG renamed `.jpg`, or matching extension with conflicting browser MIME |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sig-r2-png-renamed.jpg` | 19,619 B | Correct mismatch warning is displayed | EXTENSION MISMATCH · PNG Image · signature at offset 0 · extension: Mismatch, MIME: Mismatch |
| sig-r1-sample.png sent with MIME image/jpeg (stand-in) | - | Correct mismatch warning is displayed | MIME MISMATCH · PNG Image · signature at offset 0 · extension: Match, MIME: Mismatch |

## Files

- `sig-r2-png-renamed.jpg` (19,619 B)

## Notes

The second check sends a correctly named PNG with a conflicting browser MIME type (image/jpeg). A browser picks the MIME type from the extension, so this case cannot be made with a file alone.
