# Audio evidence and data flow

## File identity and providers

File selection opens a local preview. **Analyze Audio** creates a UUID and an abort controller, decodes one file at a time, resamples to 16 kHz through Web Audio, and keeps channel zero. It sends that PCM to the existing analysis path and accepts the direct reply only when its UUID matches the active upload. The service worker also attaches the UUID to upload broadcasts. Side panels ignore those broadcasts for file reports. Clearing or replacing the upload aborts its local work, releases its PCM reference, terminates obsolete workers, and revokes the playback URL.

The server receives 16-bit PCM WAV encoded from the same decoded sample array. ZeroTrue and custom providers use the same WAV encoding. The native player swaps its original preview for the analysed channel when the report is accepted. The legacy WebSocket path receives the Float32 stream, so its analysed-channel playback has 16-bit quantization. Server selection, report history, and tab capture go through their existing paths.

The official audio detector evaluates four-second non-overlapping windows by default, may omit a tail shorter than 0.5 seconds, and averages its window scores for the recording-level audio score. The original recording verdict stays authoritative. The UI reports the highest valid window separately. The default window score bands use ≤35% for likely real and ≥65% for likely synthetic. Provider confidence appears only when supplied. The official CM statistic is derived log-odds of the highest valid score.

The report view admits time-localised scores only from the verified official contract. It validates finite bounds and scores, permits up to 10 ms of end rounding, omits overlaps and duplicates from the original lane, and removes digital-silence intervals when local samples are available. Digital silence detection is a sample check. A score is never sufficient to establish whether speech is present or authentic. ZeroTrue's summary item and custom or legacy reports with unverified time schemas remain recording-level evidence.

## Waveform, STFT, and time coordinates

The waveform keeps the minimum and maximum of every sample bucket, including transient peaks. The spectrogram takes a 512-sample periodic Hann window around each sampled frame centre, with a nominal 128-sample hop. This gives a 32 ms window, an 8 ms hop, and a 31.25 Hz bin spacing at 16 kHz. Frame edges are zero-padded. A radix-2 FFT produces 257 one-sided bins, including DC and Nyquist. Each magnitude is divided by the Hann coefficient sum, doubled for interior bins, and converted with `20 × log10(max(magnitude, 1e-8))`. The fixed display scale covers −80 to 0 dBFS.

For long files, the worker divides the nominal grid into at most 1,024 columns. It samples at most four evenly spaced frames in each column and keeps each frequency bin's peak among those frames. The overview reports the proportion of frames used. Focusing a passage recomputes the grid over that region, so short events between overview frames can become visible. The worker transfers the typed outputs and then terminates. The fallback yields cooperatively and limits itself to 256 columns with one frame per column. Spectrum values use one byte per bin, at most 257 KiB. Rendering caps canvas backing dimensions at 2,048 by 512 pixels.

The plots use integer sample offsets, with bucket edges mapped to the actual visible sample span. Selection and detector coverage use the same offsets. Coverage counts the union of intersecting intervals, while the peak remains a window score. The native player supplies elapsed time for the playhead. Passage playback stops at the selected endpoint using the browser media clock and timer. The sample offsets define inference excerpts exactly. Playback can stop a little later on a busy browser.

Acoustic frequency bins show signal magnitude. They do not provide model attribution or detection resolution.

## Same-model Fine Scan

Fine Scan plans complete four-second excerpts on a one-second sample grid within the selection. For a fractional endpoint it adds one end-aligned excerpt when necessary. A four-to-twelve-second selection yields no more than nine distinct requests. A shorter final hop improves end coverage without changing the model's four-second window.

The original response includes the official server settings revision separately from the report. Fine Scan verifies that revision and the host permission before sending any request. It keeps a private settings snapshot for that run and rechecks it before each attempt and after each response. It validates the model identifier and the revision when the original server supplied one. A single valid returned segment is mapped from local to recording samples. A provider response with zero segments can supply a validated whole-excerpt score anchored to the requested bounds.

Requests run sequentially. The scan can issue at most two retries in total and one per excerpt. It retries transient transport or service errors and honours `Retry-After` within a ten-second waiting budget. A longer delay, an exhausted rate limit, access rejection, a configuration change, or a model change stops subsequent uploads. Cancellation aborts the browser request and ignores late replies. A server task already accepted may continue. Partial results keep their status and their exact excerpt boundaries.

Fine Scan requests go directly through the official client and never create extension history entries or replace the original report. Network uploads use generic filenames. Existing local history keeps its file label. The workbench retains no PCM, visual output, or Fine Scan data in extension storage. The 10-minute cap keeps the largest encoded mono WAV below the default 25 MB server limit. A compressed file can still expand during browser decoding before the decoded duration is known.

The JSON download retains summary metadata and validated original windows. With explicit consent, it also includes waveform and spectrogram images generated by the shared bounded DSP worker. It exports neither raw audio nor Fine Scan results.
