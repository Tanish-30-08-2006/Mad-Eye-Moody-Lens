# SHA-256 Generator & Comparator — Practical EQA Test Guide

Use this guide with `sha256-generator-comparator-eqa.md`. The feature runs in the browser; ordinary testing can be completed entirely on the website. No backend/API testing is required for the normal feature flow.

## Prepare simple test files

Create a folder containing:
- `abc.txt` with exactly the text `abc`.
- `abc-copy.txt`, an exact copy of `abc.txt`.
- `abc-edited.txt`, with one character changed.
- An empty file.
- A small JPG or PDF (to show that the tool accepts non-text files).
- Optional: a file larger than 1 GB (only if one is already available).

Known SHA-256 value for the text `abc`:

`ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`

You can use this same value in the pasted-hash comparison tests.

# Part A — Generate SHA-256 Hashes

## 1. File input — SHA-G1 to SHA-G3

1. Open the SHA-256 Generator & Comparator page.
2. In **Generate Hashes**, select `abc.txt` and generate its hash (SHA-G1).
3. Confirm the generated hash matches the known value above.
4. Select the empty file (SHA-G2). It should successfully produce the SHA-256 empty-input digest:
   `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`
5. Only test SHA-G3 if a file larger than 1 GB is readily available. The code rejects it with a client-side browser-memory limit error. Do not create a huge file just for this test.

Try one non-text file if convenient. The tool accepts any file type because it hashes raw bytes.

## 2. Batch actions — SHA-B1 to SHA-B3

1. Select one file. Confirm it appears in the queue (SHA-B1).
2. Select two or three files together. Click **Generate All Hashes** and confirm each row reaches a completed/hash result (SHA-B2).
3. Remove one queued file and confirm it disappears.
4. Click **Clear All** and confirm the queue is emptied (SHA-B3).

The implementation processes up to two files concurrently. You do not need to measure processing speed.

## 3. Output and export — SHA-O1 to SHA-O3

1. Use `abc.txt` and confirm its hash matches the known value (SHA-O1).
2. Click **Export CSV** after at least one hash has completed. Open the downloaded CSV and check it contains the filename and digest (SHA-O2).
3. Click **Export JSON**. Open the downloaded file and check it contains file information and the hash (SHA-O3).

Export buttons are disabled until at least one file has a completed hash. This is expected.

# Part B — Compare Hashes and Files

## 4. Pasted hash validation — SHA-P1 to SHA-P5

Open **Compare Hashes & Files** and choose **Paste Hashes**.

Use the following simple inputs:

- **SHA-P1:** paste the known `abc` hash into Hash A.
- **SHA-P2:** paste the same hash in uppercase, with spaces around it and/or a leading `0x`. It should still be accepted after normalization.
- **SHA-P3:** leave Hash A empty and enter a valid hash in Hash B. Click Compare. Expect an empty-field validation message.
- **SHA-P4:** enter a 63-character hash. Expect a length validation message.
- **SHA-P5:** enter 64 characters but replace one character with `z`. Expect an invalid-character message.

The Compare button is disabled until both fields contain non-whitespace text. For SHA-P3, enter a valid value in the other field so the button is enabled, then leave the tested field empty only if the UI permits; otherwise use a whitespace-only value.

## 5. Hash comparison outcome — SHA-C1 to SHA-C3

1. Paste the same valid hash into A and B. Click **Compare Hashes**. Expect a match (SHA-C1).
2. Paste the known `abc` hash in A and the empty-file hash in B. Expect a no-match result (SHA-C2).
3. Enter one valid and one malformed digest. Expect an invalid-hash result (SHA-C3).

Use **Clear** between tests to reset the inputs and result.

## 6. File comparison — SHA-F1 and SHA-F2

Choose **Upload Files**.

1. Select `abc.txt` as File A and the exact copy `abc-copy.txt` as File B. Expect the same digest and a match result (SHA-F1).
2. Select `abc.txt` as File A and `abc-edited.txt` as File B. Expect different digests and a no-match result (SHA-F2).

The tool compares raw file bytes. Different filenames do not prevent a match; identical filenames do not guarantee one.

# Part C — Verify Manifest

## 7. Manifest input — SHA-M1 to SHA-M7

1. In **Generate Hashes**, hash `abc.txt` and export a JSON manifest.
2. Open **Verify Manifest** and load the exported JSON file. Expect a valid-manifest message and the registered file count (SHA-M1).
3. Paste `{bad json` into the manifest text area (SHA-M3). Expect a parse error.
4. Paste `[]` (SHA-M4). Expect an error because the manifest must be a JSON object.
5. For SHA-M5, use a JSON object with `schemaVersion` set to `2.0` and a `files` array. Expect an unsupported-version error.
6. For SHA-M6, use a version-1 manifest whose file entry has a missing filename or a hash that is not 64 hexadecimal characters. Expect a validation error.
7. For SHA-M7, load a manifest containing two entries with the same filename. Expect a duplicate-filename warning. The manifest can still be accepted, but verification will treat the duplicate name as ambiguous.

For SHA-M2, clear the manifest text. The page should return to its empty state without showing a validation error.

## 8. Verify files against manifest — SHA-V1 to SHA-V6

Use the manifest exported from `abc.txt` as the baseline.

1. **SHA-V1 — MATCHED:** upload the unchanged `abc.txt`. Run **Verify Files Against Manifest**. Expect `MATCHED`.
2. **SHA-V2 — MODIFIED:** create a manifest from `abc.txt`, then upload `abc-edited.txt` renamed to `abc.txt` so the filename matches but the bytes differ. Expect `MODIFIED`.
3. **SHA-V3 — MISSING:** load a manifest listing `abc.txt` but upload no candidate file with that name. If there are no candidates, the Run button is not available; include another file or test the service-level case. Expect the manifest entry to be `MISSING`.
4. **SHA-V4 — UNEXPECTED:** upload an additional file whose filename is not listed in the manifest. Expect `UNEXPECTED`.
5. **SHA-V5 — INVALID/ambiguous:** use a manifest with duplicate filenames, or upload two candidates with the same filename. Expect a duplicate warning and an `INVALID` status for the ambiguous entry.
6. **SHA-V6 — INVALID candidate:** the UI hashes uploaded candidates before verification. A normal file generally hashes successfully; this class is difficult to trigger manually without a read/hash failure. Mark it **Not tested** unless you can reproduce a genuine hashing error.

**Important for SHA-V2:** the manifest comparison is filename-based and then hash-based. Keep the filename the same while changing file content; otherwise the result becomes MISSING plus UNEXPECTED rather than MODIFIED.

## What to record

For every attempted class, record **Pass**, **Fail**, or **Not tested** in your notes. Keep a screenshot of the generated digest, comparison result, manifest validation message, or verification status. Tick `Verified` only after observing the expected result.

## Smallest useful demonstration

If you have limited time, demonstrate these five:
1. Generate the known hash for `abc.txt`.
2. Generate the hash for an empty file.
3. Compare identical and different pasted hashes.
4. Compare an exact-copy file pair and a changed file pair.
5. Export a manifest, then verify the original file as `MATCHED` and a changed same-name file as `MODIFIED`.

**No API testing is required** for these ordinary cases. The SHA-256 feature is implemented locally in the browser using Web Crypto; the UI explicitly states that files are not uploaded to the server.
