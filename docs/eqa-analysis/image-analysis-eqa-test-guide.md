# Image Analysis — Practical EQA Test Guide

Use this guide with `image-analysis-eqa.md`. Test through the website wherever possible. Use a direct API request only when the browser prevents you from reaching a backend validation case.

## Before testing

Prepare these files:
- One ordinary JPG, PNG and WEBP image.
- One image with a clearly visible face.
- One image with no face.
- One empty file.
- One corrupted image.
- One image larger than 10 MB.
- One image above 40 million pixels but below 10 MB.
- One text or PDF file renamed with a `.jpg` extension.

Use the same browser and local environment for all website tests. Do not use a real model verdict as the pass/fail condition.

## 1. File format — IMG-F1 to IMG-F4

1. Open the Image analysis page.
2. Select a JPG, then PNG, then WEBP file.
3. Confirm each file is accepted and the Analyse button becomes available.
4. Run each supported file and confirm that an analysis result is displayed.
5. For IMG-F4, select the renamed text/PDF file. If the browser blocks it before upload, that only verifies the frontend filter.

**Backend check for IMG-F4 (only if needed):** send the renamed file to `POST /api/v1/analyze/image`. Expected response: HTTP 415 for unsupported actual content.

## 2. File size and presence — IMG-S1 to IMG-S3

1. Select a small, non-empty image and confirm it can be analysed (IMG-S1).
2. Select a zero-byte file (IMG-S2). Confirm it is rejected or cannot be submitted.
3. Select an image larger than 10 MB (IMG-S3). Confirm the website shows the size-limit error and does not start analysis.

For IMG-S2, if the browser prevents selecting the empty file, use the API endpoint to confirm backend rejection (expected HTTP 422). For IMG-S3, expected backend response is HTTP 413. Do not change server limits just to make a manual test easier.

## 3. Image content — IMG-C1 to IMG-C3

1. Upload an ordinary image that opens correctly (IMG-C1). Confirm that a result appears.
2. Upload a corrupted image (IMG-C2). Confirm that it is rejected rather than producing a normal analysis result.
3. Upload an image above 40 million pixels but below 10 MB (IMG-C3). Confirm rejection due to pixel count.

IMG-C2 and IMG-C3 may need direct API testing if the browser rejects the file first. Expected backend status is HTTP 422 for both. Keep the oversized-pixel image below 10 MB so the file-size limit does not become the reason for rejection.

## 4. Face-detection outcome — IMG-P1 and IMG-P2

1. Upload a landscape/object image with no visible face (IMG-P1). Confirm the whole-image analysis result appears. The absence of a face score/explanation is expected.
2. Upload a clear face image (IMG-P2). Confirm the result includes the face-manipulation check. If the model detects a face and the explanation path completes, an explanation may also be shown.

Do not fail IMG-P2 solely because a particular image is not detected as a face; choose a clear, frontal, sufficiently large face image. Do not require a particular fake/real verdict.

## What counts as evidence

For each class you actually test, keep one screenshot showing the selected file or the resulting message/result. For backend-only cases, keep the API response/status as evidence. Tick the matching `Verified` box on the EQA sheet only after observing the expected result.

## Website vs API

| Class | Website test | API needed? |
|---|---|---|
| IMG-F1 to IMG-F3 | Yes | No |
| IMG-F4 | Try website first | If frontend blocks the file |
| IMG-S1 | Yes | No |
| IMG-S2 | Try website first | If empty file cannot be selected |
| IMG-S3 | Yes | Only if frontend does not expose the backend response |
| IMG-C1 | Yes | No |
| IMG-C2 | Try website first | If frontend blocks the file |
| IMG-C3 | Try website first | If frontend blocks the file |
| IMG-P1 to IMG-P2 | Yes | No |

**API endpoint:** `POST /api/v1/analyze/image`. Use the API only for the listed backend-specific checks; the normal viva demonstration can be done on the website.
