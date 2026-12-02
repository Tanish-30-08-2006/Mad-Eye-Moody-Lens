import test from "node:test";
import assert from "node:assert/strict";
import {
  computeWaveformEnvelope,
  computeStftSpectrogram,
  renderAudioVisuals,
} from "../../frontend/audio/audio-visuals.mjs";

function makeCanvas(width, height) {
  const ops = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    fillRect: (...a) => ops.push(["fillRect", ...a]),
    strokeRect: (...a) => ops.push(["strokeRect", ...a]),
    fillText: (...a) => ops.push(["fillText", ...a]),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
  };
  return {
    width,
    height,
    ops,
    getContext: () => ctx,
    toDataURL: type => `data:${type};base64,TEST`,
  };
}

test("computeWaveformEnvelope produces bounded min/max buckets", () => {
  const pcm = new Float32Array(1600);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin((2 * Math.PI * 440 * i) / 16000);
  const env = computeWaveformEnvelope(pcm, 80);
  assert.equal(env.length, 80);
  assert.ok(env.every(([lo, hi]) => lo <= hi && lo >= -1 && hi <= 1));
});

test("computeStftSpectrogram computes 0-8 kHz STFT bins for 16 kHz audio", () => {
  const pcm = new Float32Array(16000);
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin((2 * Math.PI * 1000 * i) / 16000);
  const spec = computeStftSpectrogram(pcm, 16000, 512, 64);
  assert.equal(spec.freqMaxHz, 8000);
  assert.equal(spec.bins, 257);
  assert.ok(spec.frames > 0 && spec.frames <= 64);
  assert.ok(spec.maxDb > spec.minDb);
});

test("renderAudioVisuals draws waveform, spectrogram, and per-window overlay for export", () => {
  const pcm = new Float32Array(8000);
  for (let i = 0; i < pcm.length; i++) pcm[i] = 0.5 * Math.sin((2 * Math.PI * 800 * i) / 16000);
  const wf = makeCanvas(320, 86);
  const sp = makeCanvas(320, 120);
  const timeline = [
    { start_sec: 0, end_sec: 0.25, p_spoof: 0.88, category: "POSSIBLE_SYNTHETIC_SPEECH" },
    { start_sec: 0.25, end_sec: 0.5, p_spoof: 0.12, category: "LIKELY_NATURAL" },
  ];
  const out = renderAudioVisuals({
    pcm,
    sampleRate: 16000,
    timeline,
    durationSec: 0.5,
    waveformCanvas: wf,
    spectrogramCanvas: sp,
  });
  assert.deepEqual(out.freqRangeHz, [0, 8000]);
  assert.equal(out.fftSize, 512);
  assert.ok(out.waveformBins > 0);
  assert.ok(out.spectrogramFrames > 0);
  assert.equal(out.waveformPng, "data:image/png;base64,TEST");
  assert.equal(out.spectrogramPng, "data:image/png;base64,TEST");
  assert.ok(wf.ops.some(op => op[0] === "fillText" && op[1] === "88%"));
  assert.ok(sp.ops.some(op => op[0] === "fillText" && op[1] === "8 kHz STFT"));
});
