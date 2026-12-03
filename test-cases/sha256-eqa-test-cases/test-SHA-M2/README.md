# test-SHA-M2: Empty manifest text

Source: `docs/eqa-analysis/sha256-generator-comparator-eqa.md`

| Field | Value |
|---|---|
| EC ID | SHA-M2 |
| Equivalence class | Empty manifest text |
| Type | Invalid/empty input |
| Representative input | Leave manifest text blank |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `sha-m2-empty-manifest.json` | 0 B | No manifest is loaded; no error is required while empty | No manifest loaded, no error shown (the page skips checking while the box is empty) |

## Files

- `sha-m2-empty-manifest.json` (0 B)

## Notes

The file is empty: leave the manifest box blank, or load this file.
