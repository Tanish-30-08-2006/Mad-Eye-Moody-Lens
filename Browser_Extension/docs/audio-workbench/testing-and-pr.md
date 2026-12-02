# Verification and pull request handoff

## Base and overlapping changes

The integration base is `281d4e3689a764bf3b8a632ab2689410ccaec68e`, the GitHub `main` tip verified on 2 December 2026. It includes the extension redesign, website redesign, and previous audio security fixes. [#226](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/226) · [#219](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/219) · [#220](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/220) · [#202](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/202)

- **#231** was an open draft. The workbench adapts its radix-2 FFT in the same audio visuals module and supplies the analysed-channel player and synchronized plots. At integration, keep one player and the bounded DSP module. Merge the report export and provider selector with the owning contributor. Review visual export explicitly since waveform envelopes and spectrograms are audio-derived. [#231](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/231)
- **#230** was open. Its provider profile registry and selector remain with that PR. When it lands, preserve the direct response UUID, broadcast tag, and server revision through all branches. Extend settings invalidation to profile changes and test custom reports as recording-only. [#230](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/230)
- **#238** was open and also touches the extension design. Recheck side-panel styles and responsive widths if it lands before the workbench. [#238](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/238)

## Test commands

Run the extension suite from the repository root in PowerShell.

```powershell
Push-Location Browser_Extension/backend
npm.cmd test
Pop-Location
Push-Location Browser_Extension
node --test tests/*.cjs
Pop-Location
git diff --check main...HEAD
```

| Suite | Base passed / failed / skipped | Workbench passed / failed / skipped |
| --- | --- | --- |
| Extension backend `npm.cmd test` | 173 / 0 / 5 | 193 / 0 / 6 |
| Extension `node --test tests/*.cjs` | 13 / 0 / 0 | 13 / 0 / 0 |
| Loopback `node --test tests/e2e-server.test.mjs` | 5 / 0 / 0 | 6 / 0 / 0 |

Both suites exited with code 0. The default backend run skips the six live API cases unless `MML_E2E_URL` is set. All six passed separately on the repository's FastAPI app with stub detectors, eager Celery, SQLite, fakeredis, and local FFmpeg. With a running stub server, use `node --test tests/e2e-server.test.mjs` from `Browser_Extension/backend`. For all cases, set `MML_E2E_IMAGE` to a valid PNG and `MML_E2E_VIDEO` to a small MP4. The suite covers readiness, image, original audio, Fine Scan, video polling, and API errors.

Chromium 148 loaded the unpacked MV3 extension. The browser smoke check used generated stereo audio and intercepted provider responses. It exercised 320 px and 780 px widths, waveform and spectrogram computation, first-channel playback, pointer and numerical selection, focus, seek, selection playback, all three verdicts, a same-duration replacement with a late response, a short recording, a long sampled overview, invalid input, URL revocation, a recording-only ZeroTrue response, captured-audio status messages, Fine Scan confirmation, a complete run, cancellation, and a simulated server outage. Live toolbar-initiated capture still needs a manual check. Real detector weights and the Transformers runtime were unavailable locally.

### Manual checks on a configured workstation

1. Follow the [setup instructions](README.md) with the extension loaded unpacked and the official server running. Test at both a narrow and a wide side-panel width.
2. Analyze a stereo WAV with different tones in each channel. Confirm playback and the spectrogram use the first channel. Click the timeline, drag a reversed selection, edit both endpoints by keyboard, play the passage, focus it, and return to full view.
3. Select 5.25 seconds and check for three initial Fine Scan requests. Confirm the disclosure, verify each four-second interval, and compare the original verdict before and after. Repeat and cancel during the second request. Revoke host permission or change server settings during another scan and confirm no new request starts.
4. Switch the audio engine to ZeroTrue and re-analyze. Verify the recording verdict, waveform and spectrogram remain available and timed scores and same-model Fine Scan are unavailable. Recheck a custom profile after #230 is integrated.
5. Open a normal webpage playing audio, invoke the extension toolbar action for that tab, and choose **Analyze Tab Audio**. Check progress, **Stop & Analyze**, report rendering, and history. This step requires a real browser toolbar activation. After #231 is integrated, also recheck the report download and inspect the JSON for the agreed evidence fields and privacy exclusions.

## Issue drafts and traceability

Only the existing waveform and spectrogram issue is a candidate for closure by this branch. Provider selection and export have overlapping owners and stay open here. [#57](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/57) · [#205](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/205) · [#206](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/206)

| Requirement | Current behavior at base and scope | Acceptance criteria | Commit |
| --- | --- | --- | --- |
| Preserve report-to-audio identity | `sidepanel.js` renders the upload reply and audio broadcasts without correlation. | Replacing a file with another of equal duration renders only the latest matched UUID. Clearing, decoding failure, and settings changes invalidate pending responses. | `b83e09d` |
| Make evidence provider-aware | `sidepanel.js` mixes provider confidence, recording score, and maximum window score and describes likely real as verified. | Recording verdict stays authoritative. Scores, confidence, and derived CM have separate labels. Unknown, invalid and recording-only evidence has no timed color. | `b83e09d` and final integration commit |
| Add waveform and spectrogram | The base report has no local signal plots. Reuse #57. | Show first-channel amplitude and 0–8 kHz magnitude with an 80 dB display range and bounded, disclosed overview computation. | `4f8e894` |
| Synchronize timeline and playback | The report has no seekable analysed-channel preview or shared selection. | Plots and score lane follow one playhead. A user can seek, drag, use keyboard endpoints, play a passage, and toggle focus. | `86f5737` |
| Inspect suspicious passages | The report lists incidents as text, with no navigation or coverage. | Up to three validated likely-synthetic intervals seek correctly. Selection shows duration, intersecting windows, peak and union coverage. | `86f5737` |
| Add overlapping Fine Scan | The official client supports full audio uploads but the side panel offers no same-model excerpt rescan. | Confirm 4–12 seconds and up to nine four-second excerpts. Handle cancellation, access changes, bounded retries and partial results without replacing the original verdict or history. | `e9a0444` |
| Exercise integration paths | Existing tests cover parsing and capture, without upload correlation, plots, playback selection or excerpt scheduling. | Add deterministic signal, geometry and lifecycle regressions and exercise Fine Scan against the stub API. | All commits |

## Changed files

The paths below are relative to `Browser_Extension`.

| Area | Files |
| --- | --- |
| Side panel | `frontend/sidepanel.js`, `frontend/sidepanel.html`, `frontend/sidepanel.css` |
| File and report | `frontend/audio/audio-file.mjs`, `frontend/audio/audio-report.mjs` |
| DSP and plots | `frontend/audio/audio-visuals.mjs`, `frontend/audio/audio-visuals-worker.mjs`, `frontend/audio/audio-plots.mjs` |
| Playback and selection | `frontend/audio/audio-timeline.mjs`, `frontend/audio/audio-workbench.mjs` |
| Fine Scan | `frontend/audio/audio-fine-scan.mjs`, `frontend/audio/audio-fine-scan-panel.mjs` |
| Background and provider clients | `backend/background.js`, `backend/audio/audio-manager.js`, `backend/audio/zerotrue-client.js`, `backend/providers/moodylens-client.js` |
| Regression and live API tests | `backend/tests/audio-workbench-report.test.mjs`, `backend/tests/audio-workbench-visuals.test.mjs`, `backend/tests/audio-workbench-timeline.test.mjs`, `backend/tests/audio-workbench-fine-scan.test.mjs`, `backend/tests/audio-workbench-integration.test.mjs`, `backend/tests/e2e-server.test.mjs` |
| Documentation | `docs/audio-workbench/README.md`, `docs/audio-workbench/architecture.md`, `docs/audio-workbench/testing-and-pr.md` |

## Pull request draft

**Add an Audio Forensics Workbench to the Chrome side panel**

Combine an analysed-channel player, waveform, spectrogram, and the original detector timeline for local audio uploads. Pair reports with their specific upload and keep the provider's recording verdict distinct from individual window scores. Add a confirmed, cancellable Fine Scan for the official Moody Lens provider. It sends complete four-second excerpts and retains independent results.

Closes #57

Coordinate the provider selector and registry with #230 and the player, plots, and export integration with #231 before merging. This branch is based on redesigned `main` at `281d4e3`. If #231 closes #57 first, remove the closing reference.

The extension suites and Chromium fixture smoke passed. The workbench tests cover upload races, bounded DSP, window timing, retry and cancellation, and noninterference with the original report. Run the workstation checks above for toolbar capture and, once integrated, report export.
