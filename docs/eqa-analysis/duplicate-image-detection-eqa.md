# Duplicate Image Detection — Equivalence Class Analysis (EQA)

**Source:** `Mad-Eye-Moody-Lens-main (3)(2).zip` — supplied project snapshot.  
**Feature:** compare a batch of images for exact duplicates and perceptually similar images.  
**Method:** use one representative test input per class. Keep invalid classes separate. Leave `Verified` blank until tested.

## 1. Number of images in a batch

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-N1 | 2 to 20 images | Valid | Select 2 images | Comparison can start | ☐ |
| DUP-N2 | Fewer than 2 images | Invalid | Select only 1 image | Comparison is blocked; API rejects the request | ☐ |
| DUP-N3 | More than 20 images | Invalid | Select 21 images | Extra files are omitted / batch is rejected at API | ☐ |

## 2. File format

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-F1 | JPG/JPEG image | Valid | A normal `.jpg` image | Accepted for comparison | ☐ |
| DUP-F2 | PNG image | Valid | A normal `.png` image | Accepted for comparison | ☐ |
| DUP-F3 | WEBP image | Valid | A normal `.webp` image | Accepted for comparison | ☐ |
| DUP-F4 | Unsupported actual content/format | Invalid | PDF or text file renamed `.jpg` | File is marked invalid and excluded | ☐ |

## 3. File size and batch size

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-S1 | Non-empty file up to and including 10 MB | Valid | Small supported image | Accepted | ☐ |
| DUP-S2 | Empty file | Invalid | Zero-byte image file | Marked invalid and excluded | ☐ |
| DUP-S3 | File larger than 10 MB | Invalid | Supported image over 10 MB | Marked invalid and excluded | ☐ |
| DUP-S4 | Total batch size up to and including 200 MB | Valid | Small files whose combined size is below 200 MB | Batch can be processed | ☐ |
| DUP-S5 | Total batch size greater than 200 MB | Invalid | Files whose combined size exceeds 200 MB | Request is rejected | ☐ |

## 4. Image integrity

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-I1 | Valid, decodable image within pixel limit | Valid | Normal image that opens correctly | Image is fingerprinted and compared | ☐ |
| DUP-I2 | Corrupted or malformed image | Invalid | Truncated/corrupt image file | Marked invalid and excluded | ☐ |
| DUP-I3 | Image exceeds configured pixel limit | Invalid | Image with more than 40 million pixels | Marked invalid and excluded | ☐ |

## 5. Comparison result

Use a batch of two valid images for each pair-based class.

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-R1 | Exact byte-for-byte duplicates | Valid result | Two copies of the same file | Listed together in an exact-duplicate group | ☐ |
| DUP-R2 | Very similar images (pHash distance 0–5) | Valid result | Same image with a small visual change | Listed as `very_similar` | ☐ |
| DUP-R3 | Potentially similar images (pHash distance 6–10) | Valid result | A modified/resized image with moderate similarity | Listed as `potentially_similar` | ☐ |
| DUP-R4 | No strong match (pHash distance above 10) | Valid result | Two visually unrelated images | Listed under no strong matches | ☐ |

## 6. Mixed-validity batch

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| DUP-M1 | Batch contains invalid files but at least 2 valid files remain | Valid batch | 2 valid images plus 1 corrupt/unsupported file | Valid images are compared; invalid file appears in failed-files list | ☐ |
| DUP-M2 | Fewer than 2 valid files remain after validation | Invalid batch | 1 valid image plus 1 invalid file | Comparison is rejected because 2 valid images are required | ☐ |

## Implementation limits in this source snapshot

| Rule | Implemented value |
|---|---|
| Minimum / maximum images | 2 / 20 |
| Supported formats | JPG, JPEG, PNG, WEBP |
| Maximum size per file | 10 MB |
| Maximum combined request size | 200 MB |
| Exact duplicate method | SHA-256 byte hash |
| Visual similarity method | 64-bit perceptual hash (pHash) |
| Very similar | Hamming distance ≤ 5 |
| Potentially similar | Hamming distance 6–10 |
| No strong match | Hamming distance > 10 |
| Image pixel limit | Shared backend limit: 40 million pixels |

**Note:** pHash similarity is a visual comparison metric, not proof that images share an origin or are authentic. Do not require an exact percentage for a manually chosen modified image; check the class only when the test pair is known to produce the intended distance.
