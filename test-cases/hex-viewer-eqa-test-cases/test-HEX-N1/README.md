# test-HEX-N1: Byte navigation: Move to the beginning and end of a file

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-N1 |
| Equivalence class | Byte navigation: Move to the beginning and end of a file |
| Type | Byte navigation |
| Representative input | Move to the beginning and end of a file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-n1-known-start-end.txt` | 10,266 B | Correct bytes and offsets are displayed | Start: "START-OF-FILE" shown at offset 00000000 (correct). End: view stops at offset 0000280F, but the file ends at 00002819; the last 10 bytes ("END-OF-FILE") are not shown |

## Files

- `hex-n1-known-start-end.txt` (10,266 B)

## Notes

Actual result differs from expected: after jumping to the end, the last 10 bytes of the file are not shown. This happens when the file size is not a multiple of 16 bytes.
