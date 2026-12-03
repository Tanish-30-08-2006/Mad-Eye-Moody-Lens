# test-SHA-B3: Remove or clear queued files

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-B3 |
| Equivalence class | Remove or clear queued files |
| Type | Valid action |
| Representative input | Remove one file, then use Clear All |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-b3-file-1.txt` | 19 B | Selected queue updates/clears | Not run here: queue buttons must be checked on the website |
| `sha-b3-file-2.txt` | 19 B | Selected queue updates/clears | Not run here: queue buttons must be checked on the website |
| `sha-b3-file-3.txt` | 19 B | Selected queue updates/clears | Not run here: queue buttons must be checked on the website |

## Files

- `sha-b3-file-1.txt` (19 B)
- `sha-b3-file-2.txt` (19 B)
- `sha-b3-file-3.txt` (19 B)
- `sha-b3-all-files.zip`: all the test files above in one zip

## Notes

Use the three files to fill the queue, remove one, then click Clear All. This is a button action on the page, so it was not run here.
