# test-HEX-C1: Copy: Copy selected bytes

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-C1 |
| Equivalence class | Copy: Copy selected bytes |
| Type | Copy |
| Representative input | Copy selected bytes |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-c1-sample.txt` | 27 B | Clipboard contains the selected bytes in the expected format | Copy HEX gives "48 65 6C 6C 6F"; Copy ASCII gives "Hello" |

## Files

- `hex-c1-sample.txt` (27 B)
- `hex-c1-selection.txt` (71 B)
- `hex-c1-all-files.zip`: all the test files above in one zip

## Notes

The copy text is what the Copy HEX and Copy ASCII buttons put on the clipboard. The clipboard itself was not tested.
