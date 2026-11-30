# Duplicate Image Detection — Practical EQA Test Guide

Use this guide with `duplicate-image-detection-eqa.md`. This feature is suitable for a straightforward website demonstration: select a small batch of images and compare them. The API is only needed for cases the website prevents you from submitting.

## Prepare a small test folder

Prepare these files:
- `same-a.png` and `same-b.png`: exact copies of the same file.
- `similar-original.png` and `similar-edited.jpg`: same scene, with a small resize or brightness change.
- `unrelated-a.png` and `unrelated-b.png`: clearly different images.
- One ordinary JPG, one PNG and one WEBP.
- One zero-byte file, one corrupted image and one text/PDF file renamed `.jpg`.
- One image larger than 10 MB, if readily available.
- For the pixel-limit case, one image above 40 million pixels but below 10 MB, if readily available.

You do not need to create every large boundary file if it is impractical. Record those classes as **Not tested**.

## 1. Number of images — DUP-N1 to DUP-N3

1. Open the Duplicate Image Detector page.
2. Select exactly 2 valid images and confirm the Compare button is enabled (DUP-N1).
3. Select only 1 valid image. The Compare button should remain disabled (DUP-N2).
4. Try selecting 21 small valid images. The UI should show that the maximum is 20 and omit extras (DUP-N3).

If testing the API directly, use `POST /api/v1/duplicate-detection/compare`. The backend expects 2–20 files and returns HTTP 400 when the count is outside that range. A zero-file request may be rejected by FastAPI request validation before the service runs.

## 2. File format — DUP-F1 to DUP-F4

1. Select a JPG, PNG and WEBP image. Confirm each appears in the selected-image list without an error (DUP-F1 to DUP-F3).
2. Select a PDF or text file renamed `.jpg` (DUP-F4). It may be rejected by the browser-side validation.
3. If the frontend accepts a misleading extension/MIME combination, the backend still checks the actual file content and should mark unsupported content as failed.

You can use a single mixed batch for the three supported formats. The expected outcome is that all three are counted as valid.

## 3. File and batch size — DUP-S1 to DUP-S5

1. Select an ordinary small image (DUP-S1).
2. Select a zero-byte file (DUP-S2). It should be marked invalid.
3. If available, select an image larger than 10 MB (DUP-S3). It should be marked invalid.
4. Keep a small batch whose combined size is below 200 MB (DUP-S4). It should be accepted.
5. Only test a batch above 200 MB if suitable files already exist (DUP-S5). The backend rejects a request once cumulative bytes exceed the limit.

The per-file limit is checked before comparison. The combined request limit is enforced by the backend and may need API verification if the UI does not make it practical to select such a large batch.

## 4. Image integrity — DUP-I1 to DUP-I3

1. Select a normal image that opens correctly (DUP-I1).
2. Select a corrupted/truncated image (DUP-I2). It should appear in the failed-files list after a comparison request, provided at least two other valid images remain.
3. For DUP-I3, use an image above 40 million pixels but under 10 MB if you already have one. It should be marked invalid due to resolution.

For invalid-file tests, include two additional valid images in the same batch. This lets the comparison complete and report the bad file rather than rejecting the whole batch because too few valid images remain.

## 5. Comparison result — DUP-R1 to DUP-R4

Run each pair as a separate small comparison:

- **DUP-R1:** upload `same-a.png` and `same-b.png`. Expect one exact-duplicate group containing both filenames.
- **DUP-R2:** upload the original and a lightly modified copy. Expect a `very_similar` match only if their pHash distance is 0–5.
- **DUP-R3:** use a known pair whose pHash distance is 6–10. Expect `potentially_similar`.
- **DUP-R4:** upload two clearly unrelated images. Expect the pair under No Strong Matches.

The backend uses SHA-256 for exact byte matches and pHash for visual similarity. Exact duplicates are not repeated in the visually-similar list. Do not treat the displayed bit-similarity percentage as a forensic probability.

**Practical note for R2/R3:** a random edited image may fall into a different distance band than expected. If you cannot prepare a pair with a known pHash distance, verify R1 and R4 on the website and mark R2/R3 as not tested rather than guessing.

## 6. Mixed-validity batch — DUP-M1 and DUP-M2

1. Select two valid images and one corrupt or unsupported file (DUP-M1).
2. Run comparison. The two valid images should be compared, and the invalid file should appear under Failed Files.
3. For DUP-M2, select one valid image and one invalid image. The website should prevent comparison because fewer than two valid images remain. The API also rejects the request.

## Optional: download report

After a successful comparison, click **Download Forensic Report**. Confirm that a PDF is downloaded and can be opened. This is a useful extra functional check, but it is not required for the core EQA classes above.

## What to record

For every class attempted, record **Pass**, **Fail**, or **Not tested** in your own notes. Capture one screenshot of the selected files, validation message, result group, failed-files list or report download as appropriate. Tick the EQA sheet only after observing the expected behaviour.

## Website vs API

| Class group | Website sufficient? | API/backend needed? |
|---|---|---|
| DUP-N1, DUP-N2 | Yes | No |
| DUP-N3 | Yes | Only to confirm backend rejection |
| DUP-F1 to DUP-F3 | Yes | No |
| DUP-F4 | Try website first | If browser validation does not test actual-content validation |
| DUP-S1 to DUP-S3 | Yes | Only if frontend does not show the result clearly |
| DUP-S4 | Yes | No |
| DUP-S5 | Usually impractical on website | Yes |
| DUP-I1 to DUP-I2 | Yes, with two other valid files in the batch | If required to inspect backend response |
| DUP-I3 | If suitable sample is available | Possibly |
| DUP-R1 and DUP-R4 | Yes | No |
| DUP-R2 and DUP-R3 | Yes, if known test pairs are available | API can help inspect returned distance |
| DUP-M1 and DUP-M2 | Yes | Only if the UI behaviour is unclear |

**API endpoint:** `POST /api/v1/duplicate-detection/compare`. Successful comparison returns HTTP 200 and a structured response containing exact groups, similar matches, no-strong-match pairs, failed files and summary counts.
