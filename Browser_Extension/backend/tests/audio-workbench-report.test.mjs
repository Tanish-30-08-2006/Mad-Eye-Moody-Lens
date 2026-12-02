import assert from "node:assert/strict";
import { test } from "node:test";
import { toAudioReport } from "../providers/moodylens-client.js";
import { audioReportForExport, audioReportView, scoreBand } from "../../frontend/audio/audio-report.mjs";
import { decodeAudioFile, encodeAudioPcm } from "../../frontend/audio/audio-file.mjs";

test("recording verdict and maximum valid original window are independent", () => {
  const result = {
    fake_probability: 0.31, verdict: "likely_real",
    segments: [
      { start: 0, end: 4, fake_probability: 0.35 },
      { start: 4, end: 8, fake_probability: 0.65 },
      { start: 8, end: 12, fake_probability: null },
      { start: 8, end: 12, fake_probability: -0.1 },
      { start: 12, end: 16, fake_probability: 0.99 },
    ],
  };
  const pcm = new Float32Array(12.25 * 16000).fill(0.1);
  const report = toAudioReport(result, 12.25);
  const view = audioReportView(report, pcm);
  assert.equal(view.label, "Likely real");
  assert.equal(view.score, 0.31);
  assert.equal(view.confidence, null);
  assert.equal(view.peak, 0.65);
  assert.equal(view.derivedCm, true);
  assert.deepEqual(view.windows.map(w => w.band), ["real", "fake"]);
  assert.deepEqual(view.suspicious, [{ start: 64000, end: 128000, score: 0.65, band: "fake" }]);
  assert.equal(audioReportView(report, pcm.fill(0)).windows.length, 0);
  assert.deepEqual([null, NaN, 0.35001, 0.64999].map(scoreBand), ["unknown", "unknown", "uncertain", "uncertain"]);
});

test("missing, unknown, silent, duplicate and invalid windows stay unscored", () => {
  const valid = { start_sec: 0, end_sec: 4, is_speech: true, p_spoof: 0.81, category: "POSSIBLE_SYNTHETIC_SPEECH" };
  const report = { engine: "moodylens_server", duration_sec: 16, overall_verdict: "UNCERTAIN",
    timeline: [valid, valid, { ...valid, start_sec: 4, end_sec: 3 }, { ...valid, start_sec: 4, end_sec: 9 },
      { ...valid, start_sec: 8, end_sec: 12, is_speech: false },
      { ...valid, start_sec: 12, end_sec: 16, category: "unknown" }],
  };
  const view = audioReportView(report);
  assert.equal(view.label, "Inconclusive");
  assert.equal(view.windows.length, 1);
  for (const engine of ["cloud_zerotrue", "custom", "unknown", undefined]) {
    const recording = audioReportView({ ...report, engine, ai_probability: undefined, confidence: 0.91 });
    assert.equal(recording.score, null);
    assert.equal(recording.confidence, 0.91);
    assert.deepEqual(recording.windows, []);
    assert.deepEqual(recording.suspicious, []);
  }
  assert.equal(audioReportView({ ...report, overall_verdict: "NO_SPEECH" }).windows.length, 0);
});

test("file decode keeps channel zero and closes the context on success and error", async () => {
  let closed = 0;
  let fail = false;
  const pcm = new Float32Array([0.1, -0.2]);
  const file = { name: "test.wav", type: "", size: 8, arrayBuffer: async () => new ArrayBuffer(8) };
  globalThis.AudioContext = class {
    constructor({ sampleRate }) { assert.equal(sampleRate, 16000); }
    async decodeAudioData() {
      if (fail) throw new Error("decode failed");
      return { length: pcm.length, sampleRate: 16000, getChannelData(channel) {
        assert.equal(channel, 0);
        return pcm;
      } };
    }
    async close() { closed++; }
  };
  try {
    assert.equal(await decodeAudioFile(file, new AbortController().signal), pcm);
    assert.deepEqual(Buffer.from(encodeAudioPcm(pcm.subarray(1)), "base64"), Buffer.from(pcm.buffer, 4, 4));
    fail = true;
    await assert.rejects(decodeAudioFile(file, new AbortController().signal), /decode failed/);
    await assert.rejects(decodeAudioFile({ ...file, size: 26 * 1024 ** 2 }, new AbortController().signal), /25 MB/);
    assert.equal(closed, 2);
  } finally {
    delete globalThis.AudioContext;
  }
});

test("JSON export preserves validated timestamps and keeps audio-derived visuals opt-in", () => {
  const report = {
    engine: "moodylens_server", overall_verdict: "UNCERTAIN", duration_sec: 4,
    fileName: "private-source.wav", pcm_b64: "private-pcm", apiKey: "private-key",
    timeline: [{ start_sec: 0, end_sec: 4, is_speech: true, p_spoof: 0.8, category: "POSSIBLE_SYNTHETIC_SPEECH",
      apiKey: "window-key" }],
  };
  const output = audioReportForExport(report, audioReportView(report));
  assert.equal(output.timeline[0].timestamp_range, "0–4 s");
  assert.equal(output.timeline[0].p_spoof, 0.8);
  assert.equal(output.timeline[0].category, "POSSIBLE_SYNTHETIC_SPEECH");
  assert.equal(output.timeline[0].cm_score, -1.39);
  assert.equal(output.visuals, null);
  assert.doesNotMatch(JSON.stringify(output), /private-|window-key/);
  const custom = { ...report, engine: "custom_audio", providerName: "Custom Audio" };
  assert.deepEqual(audioReportForExport(custom, audioReportView(custom)).timeline, []);
});
