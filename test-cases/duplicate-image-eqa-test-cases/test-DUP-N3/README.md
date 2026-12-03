# test-DUP-N3: More than 20 images

Source: `docs/eqa-analysis/duplicate-image-detection-eqa.md`

| Field | Value |
|---|---|
| EC ID | DUP-N3 |
| Equivalence class | More than 20 images |
| Type | Invalid |
| Representative input | Select 21 images |

## Results

| Test input | Size | Expected result | Actual result |
|---|---|---|---|
| `dup-n3-image-01.jpg`, `dup-n3-image-02.jpg`, `dup-n3-image-03.jpg`, `dup-n3-image-04.jpg`, `dup-n3-image-05.jpg`, `dup-n3-image-06.jpg`, `dup-n3-image-07.jpg`, `dup-n3-image-08.jpg`, `dup-n3-image-09.jpg`, `dup-n3-image-10.jpg`, `dup-n3-image-11.jpg`, `dup-n3-image-12.jpg`, `dup-n3-image-13.jpg`, `dup-n3-image-14.jpg`, `dup-n3-image-15.jpg`, `dup-n3-image-16.jpg`, `dup-n3-image-17.jpg`, `dup-n3-image-18.jpg`, `dup-n3-image-19.jpg`, `dup-n3-image-20.jpg`, `dup-n3-image-21.jpg` | - | Extra files are omitted / batch is rejected at API | Batch rejected: "A maximum of 20 images can be compared in a single batch." |

## Files

- `dup-n3-image-01.jpg` (4,762 B)
- `dup-n3-image-02.jpg` (9,065 B)
- `dup-n3-image-03.jpg` (8,033 B)
- `dup-n3-image-04.jpg` (4,616 B)
- `dup-n3-image-05.jpg` (8,711 B)
- `dup-n3-image-06.jpg` (7,439 B)
- `dup-n3-image-07.jpg` (4,459 B)
- `dup-n3-image-08.jpg` (8,760 B)
- `dup-n3-image-09.jpg` (6,936 B)
- `dup-n3-image-10.jpg` (4,046 B)
- `dup-n3-image-11.jpg` (9,250 B)
- `dup-n3-image-12.jpg` (6,524 B)
- `dup-n3-image-13.jpg` (3,403 B)
- `dup-n3-image-14.jpg` (9,237 B)
- `dup-n3-image-15.jpg` (6,813 B)
- `dup-n3-image-16.jpg` (4,165 B)
- `dup-n3-image-17.jpg` (8,895 B)
- `dup-n3-image-18.jpg` (7,331 B)
- `dup-n3-image-19.jpg` (4,672 B)
- `dup-n3-image-20.jpg` (8,820 B)
- `dup-n3-image-21.jpg` (7,644 B)
- `dup-n3-all-files.zip`: all the test files above in one zip

## Notes

21 images. The page itself stops you at 20; the backend rejects a 21-image batch.
