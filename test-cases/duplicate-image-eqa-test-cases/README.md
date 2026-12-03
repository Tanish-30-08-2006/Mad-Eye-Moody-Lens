# Duplicate Image Detection: EQA test files

Test files for every equivalence class in `docs/eqa-analysis/duplicate-image-detection-eqa.md`. Each `test-<EC ID>/` folder holds the test files, a zip of them when there is more than one, and a README with the expected and actual result.

The actual results come from running the project's own code on each test file.

| EC ID | Equivalence class | Type | Expected result | Actual result |
|---|---|---|---|---|
| [DUP-N1](test-DUP-N1/) | 2 to 20 images | Valid | Comparison can start | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 36) |
| [DUP-N2](test-DUP-N2/) | Fewer than 2 images | Invalid | Comparison is blocked; API rejects the request | Batch rejected: "At least 2 images are required for duplicate comparison." |
| [DUP-N3](test-DUP-N3/) | More than 20 images | Invalid | Extra files are omitted / batch is rejected at API | Batch rejected: "A maximum of 20 images can be compared in a single batch." |
| [DUP-F1](test-DUP-F1/) | JPG/JPEG image | Valid | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-F2](test-DUP-F2/) | PNG image | Valid | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 36) |
| [DUP-F3](test-DUP-F3/) | WEBP image | Valid | Accepted for comparison | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 36) |
| [DUP-F4](test-DUP-F4/) | Unsupported actual content/format | Invalid | File is marked invalid and excluded | `dup-f4-pdf-renamed.jpg` excluded: "Unsupported file format. Only JPG, PNG, and WEBP images are supported."<br>`dup-f4-text-renamed.jpg` excluded: "Unsupported file format. Only JPG, PNG, and WEBP images are supported."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-S1](test-DUP-S1/) | Non-empty file up to and including 10 MB | Valid | Accepted | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-S2](test-DUP-S2/) | Empty file | Invalid | Marked invalid and excluded | `dup-s2-empty.jpg` excluded: "File is empty."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-S3](test-DUP-S3/) | File larger than 10 MB | Invalid | Marked invalid and excluded | `dup-s3-over-10mb.jpg` excluded: "File size (12.1 MB) exceeds 10 MB limit."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-S4](test-DUP-S4/) | Total batch size up to and including 200 MB | Valid | Batch can be processed | 3 valid image(s) compared; 3 pair(s) under no strong matches (pHash distance 34, 36, 32) |
| [DUP-S5](test-DUP-S5/) | Total batch size greater than 200 MB | Invalid | Request is rejected | Batch rejected: "File is larger than 200 MB." |
| [DUP-I1](test-DUP-I1/) | Valid, decodable image within pixel limit | Valid | Image is fingerprinted and compared | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-I2](test-DUP-I2/) | Corrupted or malformed image | Invalid | Marked invalid and excluded | `dup-i2-corrupted.jpg` excluded: "Corrupted or malformed image could not be decoded safely."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-I3](test-DUP-I3/) | Image exceeds configured pixel limit | Invalid | Marked invalid and excluded | `dup-i3-over-40mp.jpg` excluded: "Image resolution (8000x5040) exceeds max allowed pixels."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-R1](test-DUP-R1/) | Exact byte-for-byte duplicates | Valid result | Listed together in an exact-duplicate group | 2 valid image(s) compared; exact-duplicate group: dup-r1-copy-1.jpg, dup-r1-copy-2.jpg |
| [DUP-R2](test-DUP-R2/) | Very similar images (pHash distance 0–5) | Valid result | Listed as `very_similar` | 2 valid image(s) compared; listed as very_similar (pHash distance 0) |
| [DUP-R3](test-DUP-R3/) | Potentially similar images (pHash distance 6–10) | Valid result | Listed as `potentially_similar` | 2 valid image(s) compared; listed as potentially_similar (pHash distance 8) |
| [DUP-R4](test-DUP-R4/) | No strong match (pHash distance above 10) | Valid result | Listed under no strong matches | 2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-M1](test-DUP-M1/) | Batch contains invalid files but at least 2 valid files remain | Valid batch | Valid images are compared; invalid file appears in failed-files list | `dup-m1-corrupted.jpg` excluded: "Corrupted or malformed image could not be decoded safely."<br>2 valid image(s) compared; 1 pair(s) under no strong matches (pHash distance 34) |
| [DUP-M2](test-DUP-M2/) | Fewer than 2 valid files remain after validation | Invalid batch | Comparison is rejected because 2 valid images are required | Batch rejected: "At least 2 valid images are required to perform comparison. 1 file(s) failed validation." |

## Sources

Photos come from the scikit-image sample images (`coffee.png` CC0, `rocket.jpg` and `astronaut.png` public domain). All other files were generated for these tests.
