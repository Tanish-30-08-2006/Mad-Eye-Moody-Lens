# Audio Forensics Workbench

1. Open **Extensions → Manage Extensions** in Chrome, turn on **Developer mode**, and load the repository’s `Browser_Extension` directory with **Load unpacked**.
2. In the extension’s **Provider Settings**, configure the **Mad-Eye Moody Lens Official Server** and grant access to its host. In the side panel’s **Audio** tab, choose it under **Where audio is checked**. The acoustic plots also work with ZeroTrue and custom audio profile uploads.
3. Open the side panel, choose **Audio**, and drop or select a file to preview it locally. Choose **Analyze Audio** to send it for analysis. The workbench then plays and plots the first channel resampled to 16 kHz. The compressed file limit is 25 MB and the decoded duration limit is 10 minutes.
4. Click a plot to seek or drag horizontally to select a passage. You can also enter start and end times in seconds. Use **Play passage**, **Focus passage**, and **Full view** to inspect it. Entries in **Most Suspicious Passages** seek to valid original model windows.
5. With an official-server report, select 4–12 seconds and choose **Fine Scan selection**. The confirmation gives the number of excerpts that will be sent. Each result stays in the Fine Scan list, so you can compare it with the original detector lane. **Cancel scan** stops further requests. The server may finish an excerpt it already accepted.
6. **Download report (JSON)** saves the recording summary and validated detector windows. Select **Include waveform and spectrogram in the JSON** to add the audio-derived plots.

The waveform shows amplitude. The spectrogram shows frequency magnitude from 0 to 8 kHz. The detector lane shows model scores where the provider supplied a valid time interval. Blank spans have no valid original score. The recording verdict and maximum window score answer different questions and appear separately.

ZeroTrue and providers with unverified interval formats can still show a recording verdict and local acoustic plots for an upload. Tabs can display the capture report and available original evidence. The interactive plots require the uploaded file’s associated PCM. The workbench releases decoded audio, playback resources, and visual buffers when a file is cleared or replaced or the panel closes.

See the [architecture](architecture.md) for the evidence model and [testing handoff](testing-and-pr.md) for commands, review notes, and the pull request draft.
