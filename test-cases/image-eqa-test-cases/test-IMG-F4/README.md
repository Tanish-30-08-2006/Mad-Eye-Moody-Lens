# test-IMG-F4: Unsupported actual file content

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: File format)

| Field | Value |
|---|---|
| EC ID | IMG-F4 |
| Equivalence class | Unsupported actual file content |
| Type | Invalid |
| Representative input | A text/PDF file renamed to `.jpg` |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-f4-pdf-renamed.jpg` | 1,854 B | PDF document (not an image) | Rejected as unsupported image content | Rejected: unsupported image format |
| `img-f4-text-renamed.jpg` | 104 B | plain text (not an image) | Rejected as unsupported image content | Rejected: unsupported image format |

## Source of files

- Generated files

## Notes

Two files: a plain-text file and a real PDF document, both renamed to `.jpg`. The extension looks like an image, but the content is not.
