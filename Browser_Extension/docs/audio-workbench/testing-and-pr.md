# Verification and pull request handoff

## Base and overlapping changes

The branch was originally built from `281d4e3689a764bf3b8a632ab2689410ccaec68e` and is now synced with GitHub `main` at `735d87559416ae86f88c9cce1329fbd372e6a248`. The original workbench tip is `4bdff08`. The merge preserves its five commits.

- **#238** supplied the current side-panel structure and theme. The merge keeps that design and inserts Acoustic Evidence into its audio report. [#238](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/238)
- **#230** supplied the provider registry and selector. The workbench sends the selected provider with the upload UUID, accepts custom profile reports as recording-level evidence, and invalidates pending uploads when the selected profile changes. Automatic verification of a profile preserves the pending upload. [#230](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/230)
- **#231** remains open and overlaps the player, plots, and report export. Coordinate that integration with the owner and review visual export because waveform envelopes and spectrograms are audio-derived. [#231](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/231)
- **#233** entered the branch through the sync with `main`. The comparison against current `main` contains workbench changes only. [#233](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/pull/233)

## Test commands

Run the extension suite from the repository root in PowerShell.

```powershell
Push-Location Browser_Extension/backend
npm.cmd test
Pop-Location
Push-Location Browser_Extension
node --test tests/*.cjs
Pop-Location
git diff --check origin/main...HEAD
```

| Suite | Current main passed / failed / skipped | Synced workbench passed / failed / skipped |
| --- | --- | --- |
| Extension backend `npm.cmd test` | 177 / 0 / 5 | 198 / 0 / 6 |
| Extension `node --test tests/*.cjs` | 13 / 0 / 0 | 13 / 0 / 0 |
| Loopback `node --test tests/e2e-server.test.mjs` | 5 / 0 / 0 | 6 / 0 / 0 |

Both suites exited with code 0. The default backend run skips the six live API cases unless `MML_E2E_URL` is set. All six passed separately on the repository's FastAPI app with stub detectors, eager Celery, SQLite, fakeredis, and local FFmpeg. With a running stub server, use `node --test tests/e2e-server.test.mjs` from `Browser_Extension/backend`. For all cases, set `MML_E2E_IMAGE` to a valid PNG and `MML_E2E_VIDEO` to a small MP4. The suite covers readiness, image, original audio, Fine Scan, video polling, and API errors.

Chromium 148 loaded the unpacked MV3 extension. The browser smoke check used generated stereo audio and intercepted provider responses. It exercised 320 px and 780 px widths, waveform and spectrogram computation, first-channel playback, pointer and numerical selection, focus, seek, selection playback, all three verdicts, a same-duration replacement with a late response, a short recording, a long sampled overview, invalid input, URL revocation, a recording-only ZeroTrue response, captured-audio status messages, Fine Scan confirmation, a complete run, cancellation, and a simulated server outage. Live toolbar-initiated capture still needs a manual check. Real detector weights and the Transformers runtime were unavailable locally.

### Manual checks on a configured workstation

1. Follow the [setup instructions](README.md) with the extension loaded unpacked and the official server running. Test at both a narrow and a wide side-panel width.
2. Analyze a stereo WAV with different tones in each channel. Confirm playback and the spectrogram use the first channel. Click the timeline, drag a reversed selection, edit both endpoints by keyboard, play the passage, focus it, and return to full view.
3. Select 5.25 seconds and check for three initial Fine Scan requests. Confirm the disclosure, verify each four-second interval, and compare the original verdict before and after. Repeat and cancel during the second request. Revoke host permission or change server settings during another scan and confirm no new request starts.
4. Switch to ZeroTrue or a custom audio profile and re-analyze. Verify the originating provider, recording verdict, waveform, and spectrogram. The original timed score lane stays unscored and Fine Scan is unavailable.
5. Open a normal webpage playing audio, invoke the extension toolbar action for that tab, and choose **Record this tab (30 s)**. Check progress, **Stop and check**, report rendering, and history. This step requires a real browser toolbar activation. After #231 is integrated, also recheck the report download and inspect the JSON for the agreed evidence fields and privacy exclusions.

## Issue drafts and traceability

The workbench addresses the existing waveform and spectrogram issue. Provider selection was handled by #230, and export remains tracked separately. [#57](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/57) · [#205](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/205) · [#206](https://github.com/Tanish-30-08-2006/Mad-Eye-Moody-Lens/issues/206)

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

This branch incorporates the redesigned side panel from #238 and the multi-provider registry from #230. Coordinate the player, plots, and report export with the owner of #231 before merging the overlapping features. If #231 closes #57 first, remove the closing reference.

The extension suites and Chromium fixture smoke passed. The workbench tests cover upload races, bounded DSP, window timing, retry and cancellation, and noninterference with the original report. Run the workstation checks above for toolbar capture and, once integrated, report export.
