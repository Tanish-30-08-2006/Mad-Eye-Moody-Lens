# Audio and Video Analysis — Practical EQA Test Guide

Use this guide with `audio-video-eqa.md`. Keep the tests small and use short sample files. Start with the website. Use API/backend checks only when the browser cannot reach the validation case or when you need to confirm a job status.

## Before testing

Prepare:
- A short speech WAV file (around 8–10 seconds).
- One MP3 and, if readily available, one FLAC/OGG/M4A file.
- A non-audio file renamed `.wav`.
- A very short audio clip under 0.5 seconds.
- One audio file over 25 MB only if you already have one; do not spend time creating a large file if it is impractical.
- A short MP4 containing a clear visible face and speech.
- A short silent MP4 containing a clear visible face.
- A short video with no visible face.
- One non-video file renamed `.mp4`.

Use short, ordinary media first. You do not need to prepare every exotic codec variant for a basic EQA demonstration.

# Part A — Audio

## 1. Format — AUD-F1 to AUD-F4

1. Open the Audio analysis page.
2. Select a WAV speech file and run Analyse (AUD-F1).
3. Repeat with an MP3 (AUD-F2).
4. If available, repeat with one FLAC, OGG or M4A file (AUD-F3). Do not create extra samples just to cover all three extensions.
5. Select a non-audio file renamed `.wav` (AUD-F4). It should not produce a normal audio result.

If the browser blocks the renamed file, that only verifies frontend filtering. For backend verification, send it to `POST /api/v1/analyze/audio`; unsupported actual content should be rejected (typically HTTP 415).

## 2. Size and duration — AUD-S1, AUD-S2, AUD-D1 to AUD-D3

1. Use the short speech file to verify the ordinary valid case (AUD-S1/AUD-D2).
2. If a ready-made file over 25 MB is available, select it and confirm the size limit is shown (AUD-S2). Otherwise mark this class as not tested; do not waste time generating a large file.
3. Select a clip shorter than 0.5 seconds (AUD-D1). It should be rejected as too short.
4. Only test a clip longer than 10 minutes if one is readily available (AUD-D3). Otherwise record it as not tested.

For backend-only confirmation, the endpoint is `POST /api/v1/analyze/audio`. The backend limit checks are 25 MB, 0.5 seconds minimum and 10 minutes maximum. Expected rejection statuses are 413 for size and 422 for duration/decode validation.

## 3. Content and output — AUD-C1, AUD-C2, AUD-O1

1. Run the short speech WAV (AUD-C1).
2. Confirm that a result appears with a synthetic-speech score and segment/timeline information.
3. Use a 9-second clip if possible (AUD-O1). The implementation divides audio into 4-second windows, so expect multiple segments (normally 3 for 9 seconds).
4. For AUD-C2, use a corrupt audio file or a file with no audio stream. Confirm that no normal analysis result is returned.

Do not expect a particular likely-real/likely-fake label. The model output depends on the recording and model behaviour.

# Part B — Video

## 4. Format — VID-F1 to VID-F3

1. Open the Video analysis page.
2. Select a short MP4 and start analysis (VID-F1).
3. If available, try one WEBM, MOV, MKV or AVI file (VID-F2). One alternate format is enough for a basic demonstration.
4. Select a non-video file renamed `.mp4` (VID-F3). It should be rejected rather than returning a valid video analysis.

The backend route is `POST /api/v1/analyze/video`. A valid submission returns HTTP 202 and a job ID. A file that fails content validation should not create a successful job.

## 5. Size, duration and resolution — VID-S1, VID-S2, VID-D1, VID-R1 and VID-R2

1. Use a short ordinary MP4 (VID-S1/VID-R1). Confirm that the job starts.
2. Only test a video over 100 MB if a suitable file is already available (VID-S2); otherwise leave it untested.
3. Only test a video longer than 10 minutes if one is available (VID-D1).
4. Standard 720p or 1080p video is sufficient for the valid resolution class (VID-R1).
5. A video above 2160 pixels in height is needed for VID-R2. This is optional for a simple manual demonstration; do not spend time generating one.

Backend rejection is expected for oversize, over-duration and above-4K-height files. The endpoint is `POST /api/v1/analyze/video`; validation errors are returned before a normal analysis result is available.

## 6. Video content and processing — VID-C1 to VID-C3, VID-A1 and VID-A2

1. Submit the short MP4 with a clear visible face and speech (VID-C1/VID-A1).
2. The API should return a job ID. Wait for processing to finish; the page should show progress while frames are scored.
3. Confirm that a completed result contains frame-based segments/details. The configured pipeline samples up to 24 frames.
4. Submit the silent video with a clear face (VID-A2). Frame analysis should still be possible; the audio check should be skipped.
5. Submit a video with no visible face (VID-C3). In this source snapshot, the pipeline may fail with the message that no face was detected. This is an expected documented limitation, not an invalid upload.
6. For VID-C2, use a corrupt video only if you have one ready. Confirm that it fails instead of returning a normal result.

## Checking a video job (only if the website does not show enough detail)

- Submit to `POST /api/v1/analyze/video`; expect HTTP 202 and a `job_id`.
- Check `GET /api/v1/jobs/{job_id}` until status becomes `done` or `failed`.
- A completed job should have a result. A failed job should show an error message.
- Do not repeatedly refresh rapidly; allow the job time to run.

## What to record

For each attempted class, record one of:
- **Pass:** observed behaviour matches the expected result.
- **Fail:** observed behaviour differs from the expected result.
- **Not tested:** required sample/environment was unavailable.

Keep a screenshot of the upload/result or error. For video, include the job status/result if visible. Do not tick a class as verified just because its code or UI exists.

## Minimal practical run for a short viva

If time is limited, prioritise these:
1. Audio: WAV speech accepted and produces a segmented result.
2. Audio: non-audio file renamed `.wav` is rejected.
3. Video: short MP4 with a visible face starts a job and completes (if worker/model setup is available).
4. Video: silent MP4 with a visible face runs frame analysis without requiring an audio check.

The remaining boundary cases can be recorded as not tested rather than creating difficult test files.
