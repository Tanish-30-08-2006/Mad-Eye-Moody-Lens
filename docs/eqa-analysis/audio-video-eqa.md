# Audio and Video Analysis — Equivalence Class Analysis (EQA)

**Basis:** supplied project ZIP `Mad-Eye-Moody-Lens-main (3)(2).zip` (source snapshot; confirm against the branch used for submission).  
**Scope:** only the audio/video upload and processing paths present in this snapshot. This is not a claim that every media file or model result works reliably.  
**Rule:** one representative input per class; keep invalid classes separate. Leave verification boxes blank until tested.

# Part A — Audio Analysis

## A1. File format

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| AUD-F1 | Supported WAV | Valid | Normal speech `.wav` | Accepted for analysis | ☐ |
| AUD-F2 | Supported MP3 | Valid | Normal speech `.mp3` | Accepted for analysis | ☐ |
| AUD-F3 | Supported FLAC, OGG or M4A | Valid | One ordinary supported file | Accepted if its actual content is recognised by the backend | ☐ |
| AUD-F4 | Unsupported or non-audio content | Invalid | Image/text file renamed `.wav` | Rejected as unsupported content | ☐ |

## A2. File size and duration

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| AUD-S1 | Non-empty audio at most 25 MB and no longer than 10 minutes | Valid | Short speech recording | Upload accepted | ☐ |
| AUD-S2 | Audio larger than 25 MB | Invalid | Audio file over 25 MB | Rejected by size limit | ☐ |
| AUD-D1 | Audio shorter than 0.5 seconds | Invalid | Very short clip | Rejected as too short | ☐ |
| AUD-D2 | Audio from 0.5 seconds through 10 minutes | Valid | Speech clip of a few seconds | Analysis proceeds | ☐ |
| AUD-D3 | Audio longer than 10 minutes | Invalid | Audio longer than 10 minutes | Rejected by duration limit | ☐ |

## A3. Audio content and output

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| AUD-C1 | Decodable audio with an audio stream | Valid | Ordinary speech recording | Analysis result with synthetic-speech score and time segments | ☐ |
| AUD-C2 | File has no audio stream or cannot be decoded | Invalid | Video/image file or corrupt audio | Rejected; no normal result | ☐ |
| AUD-O1 | Audio produces one or more 4-second analysis windows | Valid | 9-second speech clip | Timeline/segments are returned; final window may be shorter | ☐ |

# Part B — Video Analysis

## B1. File format

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| VID-F1 | Supported MP4 | Valid | Ordinary MP4 video | Accepted for video job | ☐ |
| VID-F2 | Supported WEBM, MOV, MKV or AVI | Valid | One ordinary supported video | Accepted if backend can open and decode it | ☐ |
| VID-F3 | Unsupported or non-video content | Invalid | Image/text file renamed `.mp4` | Rejected; no valid video job result | ☐ |

## B2. File size, duration and resolution

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| VID-S1 | Non-empty video at most 100 MB and no longer than 10 minutes | Valid | Short MP4 clip | Upload accepted | ☐ |
| VID-S2 | Video larger than 100 MB | Invalid | Video over 100 MB | Rejected by size limit | ☐ |
| VID-D1 | Video longer than 10 minutes | Invalid | Video over 10 minutes | Rejected by duration limit | ☐ |
| VID-R1 | Video height at or below 2160 pixels | Valid | Standard 720p/1080p video | Passes resolution validation | ☐ |
| VID-R2 | Video height above 2160 pixels | Invalid | Video taller than 2160 pixels | Rejected as above supported resolution | ☐ |

## B3. Video content and processing outcome

| EC ID | Equivalence class | Type | Representative input | Expected result | Verified |
|---|---|---|---|---|---|
| VID-C1 | Readable video containing detectable face(s) | Valid | Short clip with a clear visible face | Job completes and returns frame-based analysis | ☐ |
| VID-C2 | Video cannot be opened or frames cannot be read | Invalid | Corrupt/unsupported video stream | Job or upload fails with an error; no normal result | ☐ |
| VID-C3 | No face detected in sampled frames | Valid input; processing limitation | Clip with no visible face | Current pipeline can end the job as failed with a no-face message | ☐ |
| VID-A1 | Video has an audio track | Valid | Video with audible speech | Video job attempts the audio check as well as frame analysis | ☐ |
| VID-A2 | Video has no audio track | Valid | Silent video | Audio check is skipped; frame analysis can continue | ☐ |

## Implementation limits in this source snapshot

| Item | Audio | Video |
|---|---|---|
| UI-listed formats | WAV, MP3, FLAC, OGG, M4A | MP4, WEBM, MOV, MKV, AVI |
| Maximum upload size | 25 MB | 100 MB |
| Maximum duration | 10 minutes | 10 minutes |
| Additional limits | Minimum duration 0.5 seconds | Maximum video height 2160 pixels |
| Processing | 16 kHz mono; 4-second windows | Up to 24 evenly sampled frames; background job |
| Result shape | Synthetic-speech score and time segments | Frame timeline; face check; audio check when audio exists |

**Important scope note:** the code includes audio/video routes, detectors and API tests, but actual success still depends on installed media decoders, worker/model availability and suitable test media. A UI upload control alone does not prove the complete analysis path works. Do not test or record a specific fake/real verdict as a required outcome.
