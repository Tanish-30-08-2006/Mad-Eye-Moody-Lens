import assert from "node:assert/strict";
import { test } from "node:test";
import {
  audioTimeMatches, externalAudioReport, fractionAt, inspectRange, originalWindows, rankWindows,
  sampleAt, SAMPLE_RATE, scoreBand, selectionRange, siteAudioReport, wavExcerpt,
} from "../src/features/audio-workbench/evidence.ts";
import { computeVisuals, fftInPlace, hannWindow, loadVisuals } from "../src/features/audio-workbench/dsp.ts";
import { planFineScan, runFineScan } from "../src/features/audio-workbench/fine-scan.ts";

const tone = (seconds, hz) => Float32Array.from({ length: Math.round(seconds * SAMPLE_RATE) },
  (_, i) => Math.sin(2 * Math.PI * hz * i / SAMPLE_RATE));
const official = {
  media_type: "audio", verdict: "likely_real", fake_probability: 0.31,
  details: { duration_s: 8 }, model_versions: { voice: "r1" },
  scores: [{ task: "synthetic_speech", model: "voice", fake_probability: 0.31 }],
  segments: [{ start: 0, end: 4, fake_probability: 0.65 }, { start: 4, end: 8, fake_probability: 0.35 }],
};

test("official window evidence preserves the recording verdict and rejects unknown or misaligned windows", () => {
  const pcm = tone(8, 500);
  const report = siteAudioReport({ ...official, segments: [
    ...official.segments, official.segments[0], { start: 0, end: 4, fake_probability: 10 },
    { start: -1, end: 2, fake_probability: 0.9 }, { start: 2, end: 2.25, fake_probability: 0.9 },
  ] }, "official");
  const windows = originalWindows(report, pcm);
  assert.equal(report.verdict, "likely_real");
  assert.equal(report.recordingScore, 0.31);
  assert.deepEqual(windows.map(w => [w.start, w.end, w.band]), [[0, 64000, "fake"], [64000, 128000, "real"]]);
  assert.equal(rankWindows(windows)[0].score, 0.65);
  assert.equal(scoreBand(0.35001), "uncertain");
  assert.equal(scoreBand(0.64999), "uncertain");
  assert.equal(audioTimeMatches(report, pcm.length - 700), false);
  assert.deepEqual(originalWindows(report, pcm.subarray(0, -700)), []);
  assert.equal(originalWindows(report, pcm.fill(0, 64000)).length, 1);
});

test("ZeroTrue and custom remain recording-level even when a response includes apparent timestamps", () => {
  const pcm = tone(8, 500);
  assert.deepEqual(originalWindows(siteAudioReport(official, "zerotrue"), pcm), []);
  const report = externalAudioReport({ providerName: "External", aiProbability: undefined, confidence: 0.92,
    verdict: "likely_ai", model: "example", segments: official.segments, rawResponse: { secret: "private" } });
  assert.equal(report.recordingScore, null);
  assert.equal(report.confidence, 0.92);
  assert.deepEqual(originalWindows(report, pcm), []);
  assert.doesNotMatch(JSON.stringify(report), /private/);
});

test("timeline geometry handles clipping, reverse drags, focus and union coverage", () => {
  assert.deepEqual(selectionRange(100000, -2, 64000), { start: 0, end: 64000 });
  assert.equal(selectionRange(120, 120.1, 10000), null);
  const focus = { start: 1999, end: 194321 };
  for (const width of [312, 729.5, 1700]) {
    const sample = 67111;
    assert.equal(sampleAt(98 + width * fractionAt(sample, focus), 98, width, focus), sample);
  }
  assert.deepEqual(inspectRange({ start: 10, end: 50 }, [
    { start: 0, end: 15, score: 0.2 }, { start: 12, end: 20, score: 0.9 }, { start: 40, end: 50, score: 0.3 },
  ]), { count: 3, peak: 0.9, coverage: 0.5 });
});

test("radix-2 FFT matches a naive DFT and STFT resolves known frequency, DC, and Nyquist", () => {
  const values = Float64Array.from({ length: 8 }, (_, i) => Math.cos(i * 1.37));
  const real = values.slice(), imaginary = new Float64Array(8);
  fftInPlace(real, imaginary);
  for (let k = 0; k < values.length; k++) {
    const re = values.reduce((sum, n, i) => sum + n * Math.cos(2 * Math.PI * i * k / 8), 0);
    const im = values.reduce((sum, n, i) => sum - n * Math.sin(2 * Math.PI * i * k / 8), 0);
    assert.ok(Math.abs(re - real[k]) < 1e-10 && Math.abs(im - imaginary[k]) < 1e-10);
  }
  assert.throws(() => fftInPlace(new Float64Array(3), new Float64Array(3)), /power of two/);
  assert.deepEqual(Array.from(hannWindow(4), n => Math.round(n * 2) / 2), [0, 0.5, 1, 0.5]);
  for (const [input, bin] of [
    [tone(1024 / SAMPLE_RATE, 1000), 32],
    [new Float32Array(1024).fill(1), 0],
    [Float32Array.from({ length: 1024 }, (_, i) => (-1) ** i), 256],
  ]) {
    const { spectrum, bins } = computeVisuals(input);
    assert.equal(bins, 257);
    const row = spectrum.slice(4 * bins, 5 * bins);
    assert.equal(row[bin], Math.max(...row));
    assert.ok(row[bin] >= 254);
  }
});

test("plot budget bounds the overview and cooperative jobs can be cancelled", async () => {
  const pcm = new Float32Array(600 * SAMPLE_RATE - 3);
  pcm[42] = -0.95; pcm[43] = 0.98; pcm[44] = NaN;
  const plot = computeVisuals(pcm);
  assert.equal(plot.spectrum.length, 1024 * 257);
  assert.equal(plot.edges.at(-1), pcm.length);
  assert.ok(plot.framesUsed <= 4096 && plot.framesUsed < plot.frameCount);
  assert.ok(plot.envelope[0] < -0.94 && plot.envelope[1] > 0.97);
  assert.ok(computeVisuals(Float32Array.of(NaN, Infinity, 0)).spectrum.every(value => value === 0));
  const controller = new AbortController();
  const pending = loadVisuals(pcm, { start: 0, end: pcm.length }, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
});

test("Fine Scan plans exact four-second excerpts and caps a fractional end-aligned hop", async () => {
  const pcm = tone(12, 500);
  assert.deepEqual(planFineScan({ start: 0, end: 64000 }, pcm.length), [{ start: 0, end: 64000 }]);
  const selection = { start: 1600, end: 85601 };
  const windows = planFineScan(selection, pcm.length);
  assert.deepEqual(windows, [{ start: 1600, end: 65600 }, { start: 17600, end: 81600 }, { start: 21601, end: 85601 }]);
  assert.equal(planFineScan({ start: 0, end: pcm.length - 1 }, pcm.length).length, 9);
  assert.deepEqual(planFineScan({ start: 0, end: 63999 }, pcm.length), []);
  assert.deepEqual(planFineScan({ start: 1.5, end: 64002 }, pcm.length), []);
  pcm[1600] = 0.5;
  const file = wavExcerpt(pcm, windows[0]);
  const bytes = new DataView(await file.arrayBuffer());
  assert.equal(file.name, "audio-excerpt.wav");
  assert.equal(bytes.getUint16(22, true), 1);
  assert.equal(bytes.getUint32(24, true), SAMPLE_RATE);
  assert.equal(bytes.getUint32(40, true), 128000);
  assert.equal(bytes.getInt16(44, true), 16383);
  assert.throws(() => wavExcerpt(pcm, { start: -1, end: 63999 }), /four complete seconds/);
});

const response = (segment, revision = "r1") => ({
  ...official,
  segments: segment === null ? [] : [segment ?? { start: 0, end: 4, fake_probability: 0.73 }],
  model_versions: { voice: revision },
});
const scan = (analyze, options = {}) => runFineScan({
  pcm: tone(8, 1000), selection: { start: 1600, end: 85601 }, model: "voice", revision: "r1",
  signal: new AbortController().signal, analyze, ...options,
});

test("Fine Scan maps valid scores, tolerates partial failures, and preserves the initial recording", async () => {
  const stages = [];
  let attempt = 0;
  const result = await scan(async () => [response(), response({ start: 0, end: 3, fake_probability: 0.79 }), response(null)][attempt++],
    { onProgress: state => stages.push(state) });
  assert.deepEqual(result.windows.map(w => w.status), ["scored", "failed", "scored"]);
  assert.deepEqual(result.windows[0].scoredRange, { start: 1600, end: 65600 });
  assert.equal(result.windows[0].score, 0.73);
  assert.equal(result.windows[2].source, "Excerpt score");
  assert.equal(stages[0].windows[0].status, "sending");
  assert.equal(result.requests, 3);
  assert.equal(official.fake_probability, 0.31);
});

test("Fine Scan bounds transient retries and stops for rate limits, model changes and cancellation", async () => {
  let requests = 0;
  const retried = await scan(async () => {
    if (++requests === 1) throw Object.assign(new Error("Retry"), { status: 503, retryAfter: "0" });
    if (requests === 3) throw Object.assign(new Error("Rate limited"), { status: 429, retryAfter: "60" });
    return response();
  });
  assert.equal(retried.requests, 3);
  assert.deepEqual(retried.windows.map(w => w.status), ["scored", "failed", "skipped"]);
  const changed = await scan(async () => response(undefined, "r2"));
  assert.equal(changed.requests, 1);
  assert.match(changed.reason, /changed audio models/);
  const controller = new AbortController();
  requests = 0;
  const cancelled = await scan(async () => {
    if (++requests === 2) controller.abort();
    return response();
  }, { signal: controller.signal });
  assert.equal(cancelled.requests, 2);
  assert.deepEqual(cancelled.windows.map(w => w.status), ["scored", "cancelled", "skipped"]);
  assert.equal((await scan(async () => response(), { signal: controller.signal })).requests, 0);
});
