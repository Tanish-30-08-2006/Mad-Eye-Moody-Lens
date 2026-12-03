# test-HEX-S2: Search: Search for a sequence that does not exist

Source: `docs/eqa-analysis/hex-viewer-eqa.md` (the doc has no EC IDs; this ID was given in the test folder only)

| Field | Value |
|---|---|
| EC ID | HEX-S2 |
| Equivalence class | Search: Search for a sequence that does not exist |
| Type | Search |
| Representative input | Search for a sequence that does not exist |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| hex-s2-sample.txt: ASCII "NOT-IN-THIS-FILE" | - | Viewer reports no match | No match reported |
| hex-s2-sample.txt: HEX "DE AD BE EF" | - | Viewer reports no match | No match reported |

## Files

- `hex-s2-sample.txt` (58 B)
- `hex-s2-search-queries.txt` (55 B)
- `hex-s2-all-files.zip`: all the test files above in one zip
