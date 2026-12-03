# test-HEX-SL1: Selection: Select one or more bytes

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-SL1 |
| Equivalence class | Selection: Select one or more bytes |
| Type | Selection |
| Representative input | Select one or more bytes |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-sl1-sample.txt` | 27 B | Correct byte range is selected and the selection length is accurate | Selected offsets 7–21: 15 bytes, text "Mad-Eye Moody L" |

## Files

- `hex-sl1-sample.txt` (27 B)
- `hex-sl1-selection.txt` (91 B)
- `hex-sl1-all-files.zip`: all the test files above in one zip
