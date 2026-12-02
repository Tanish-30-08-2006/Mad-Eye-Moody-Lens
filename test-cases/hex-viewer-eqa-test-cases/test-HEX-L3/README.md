# test-HEX-L3: File loading: Open a large file

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-L3 |
| Equivalence class | File loading: Open a large file |
| Type | File loading |
| Representative input | Open a large file |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `hex-l3-large-image.png` | 20.41 MB | Viewer remains responsive and displays the requested portion of the file | Opened; reads 4,096 bytes at a time out of 21,397,543; last part also readable (4,096 bytes) |

## Files

- `hex-l3-large-image.png` (20.41 MB)
