# Image Analysis: EQA test files

Ready-made input files for every equivalence class in `docs/eqa-analysis/image-analysis-eqa.md`. Each `test-<EC ID>/` folder holds the input files and a README with the expected and actual result for each file.

| EC ID | Equivalence class | Type | Files | Expected result | Actual result |
|---|---|---|---|---|---|
| [IMG-F1](test-IMG-F1/) | Supported JPEG/JPG | Valid | `img-f1-coffee.jpeg`, `img-f1-coffee.jpg` | Accepted for analysis | Accepted for analysis |
| [IMG-F2](test-IMG-F2/) | Supported PNG | Valid | `img-f2-coffee.png` | Accepted for analysis | Accepted for analysis |
| [IMG-F3](test-IMG-F3/) | Supported WEBP | Valid | `img-f3-coffee.webp` | Accepted for analysis | Accepted for analysis |
| [IMG-F4](test-IMG-F4/) | Unsupported actual file content | Invalid | `img-f4-pdf-renamed.jpg`, `img-f4-text-renamed.jpg` | Rejected as unsupported image content | Rejected: unsupported image format |
| [IMG-S1](test-IMG-S1/) | Non-empty file, at most 10 MB | Valid | `img-s1-small-rocket.jpg` | Upload accepted | Upload accepted |
| [IMG-S2](test-IMG-S2/) | Empty file | Invalid | `img-s2-empty.jpg`, `img-s2-empty.png`, `img-s2-empty.webp` | Rejected | Rejected: the file is empty |
| [IMG-S3](test-IMG-S3/) | File larger than 10 MB | Invalid | `img-s3-over-10mb-rocket.jpg` | Rejected with size-limit message | Rejected: file is larger than 10 MB |
| [IMG-C1](test-IMG-C1/) | Decodable image within 40 million pixels | Valid | `img-c1-rocket.jpg` | Image analysis proceeds | Image accepted for analysis |
| [IMG-C2](test-IMG-C2/) | Corrupted or undecodable image | Invalid | `img-c2-corrupted-data.png`, `img-c2-garbage-after-header.jpg`, `img-c2-truncated.png` | Rejected as invalid image | Rejected: the image could not be opened |
| [IMG-C3](test-IMG-C3/) | Image exceeds 40 million pixels | Invalid | `img-c3-over-40mp-rocket.jpg` | Rejected by pixel limit | Rejected: image resolution is too large |
| [IMG-P1](test-IMG-P1/) | No face detected | Valid | `img-p1-no-face-coffee.jpg`, `img-p1-no-face-rocket.jpg` | Whole-image result only, no face check | Accepted; no face found |
| [IMG-P2](test-IMG-P2/) | One or more faces detected | Valid | `img-p2-one-face-astronaut.jpg`, `img-p2-two-faces-astronaut.jpg` | Whole-image result and face check | Accepted; 1 face found<br>Accepted; 2 faces found |

## Image sources

The photos are standard scikit-image sample images, free to reuse:

- scikit-image sample `coffee.png` (photo by Rachel Michetti, CC0)
- scikit-image sample `rocket.jpg` (SpaceX launch photo, public domain)
- scikit-image sample `astronaut.png` (NASA photo of Eileen Collins, public domain)

The two-face image puts the astronaut photo next to a mirrored copy of itself. The large IMG-S3 and IMG-C3 images are upscaled from the rocket photo. The empty, corrupted, text and PDF files were generated.
