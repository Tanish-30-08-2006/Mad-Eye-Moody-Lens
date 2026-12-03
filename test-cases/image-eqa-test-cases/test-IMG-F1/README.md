# test-IMG-F1: Supported JPEG/JPG

Source: `docs/eqa-analysis/image-analysis-eqa.md` (section: File format)

| Field | Value |
|---|---|
| EC ID | IMG-F1 |
| Equivalence class | Supported JPEG/JPG |
| Type | Valid |
| Representative input | A normal `.jpg` image |

## Results

| File | Size | Format / dimensions | Expected result | Actual result |
|---|---|---|---|---|
| `img-f1-coffee.jpeg` | 79,975 B | JPEG, 600 × 400 (240,000 px) | Accepted for analysis | Accepted for analysis |
| `img-f1-coffee.jpg` | 79,975 B | JPEG, 600 × 400 (240,000 px) | Accepted for analysis | Accepted for analysis |

## Source of files

- scikit-image sample `coffee.png` (photo by Rachel Michetti, CC0)

## Notes

Both extensions are included (`.jpg` and `.jpeg`); the content is identical.
