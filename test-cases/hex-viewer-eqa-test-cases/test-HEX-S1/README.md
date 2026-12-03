# test-HEX-S1: Search: Search for a byte sequence that exists

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-S1 |
| Equivalence class | Search: Search for a byte sequence that exists |
| Type | Search |
| Representative input | Search for a byte sequence that exists |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| hex-s1-sample.jpg: HEX "FF D8 FF" | - | Matching location is found and highlighted | Found 1 match(es), first at offset 00000000 |
| hex-s1-sample.jpg: ASCII "JFIF" | - | Matching location is found and highlighted | Found 1 match(es), first at offset 00000006 |

## Files

- `hex-s1-sample.jpg` (4,737 B)
- `hex-s1-search-queries.txt` (55 B)
- `hex-s1-all-files.zip`: all the test files above in one zip
