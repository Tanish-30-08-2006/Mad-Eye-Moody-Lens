# test-IMG-S2: Empty file

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: File size and presence)

| Field | Value |
|---|---|
| EC ID | IMG-S2 |
| Equivalence class | Empty file |
| Type | Invalid |
| Representative input | Zero-byte file |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-s2-empty.jpg` | 0 B | empty (0 bytes) | Rejected | Rejected: the file is empty |
| `img-s2-empty.png` | 0 B | empty (0 bytes) | Rejected | Rejected: the file is empty |
| `img-s2-empty.webp` | 0 B | empty (0 bytes) | Rejected | Rejected: the file is empty |

## Source of files

- Generated files

## Notes

One zero-byte file per accepted extension.
