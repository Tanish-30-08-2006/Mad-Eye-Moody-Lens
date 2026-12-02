import assert from "node:assert/strict";
import { test } from "node:test";
import { computeAudioVisuals, fftInPlace, hannWindow, loadAudioVisuals } from "../../frontend/audio/audio-visuals.mjs";

test("radix-2 FFT matches an independent complex DFT", () => {
  for (const size of [2, 4, 8, 32]) {
    const inputRe = Array.from({ length: size }, (_, n) => Math.cos(n * 1.3));
    const inputIm = inputRe.map((_, n) => Math.sin(n * 0.65));
    const real = Float64Array.from(inputRe), imaginary = Float64Array.from(inputIm);
    fftInPlace(real, imaginary);
    for (let k = 0; k < size; k++) {
      let re = 0, im = 0;
      for (let n = 0; n < size; n++) {
        const angle = -2 * Math.PI * k * n / size;
        re += inputRe[n] * Math.cos(angle) - inputIm[n] * Math.sin(angle);
        im += inputRe[n] * Math.sin(angle) + inputIm[n] * Math.cos(angle);
      }
      assert.ok(Math.abs(real[k] - re) < 1e-10);
      assert.ok(Math.abs(imaginary[k] - im) < 1e-10);
    }
  }
  assert.throws(() => fftInPlace(new Float64Array(3), new Float64Array(3)), /power of two/);
  assert.throws(() => fftInPlace(new Float64Array(4), new Float64Array(2)), /equal lengths/);
  assert.deepEqual(Array.from(hannWindow(4), n => Math.round(n * 2) / 2), [0, 0.5, 1, 0.5]);
});

test("STFT resolves 1 kHz, DC and Nyquist with one-sided amplitude", () => {
  const pcm = new Float32Array(1024);
  const inspect = (makeSample, expectedBin) => {
    pcm.set(pcm.map((_, i) => makeSample(i)));
    const { spectrum, bins } = computeAudioVisuals(pcm);
    const middle = spectrum.slice(4 * bins, 5 * bins);
    assert.equal(middle[expectedBin], Math.max(...middle));
    assert.ok(middle[expectedBin] >= 254);
    // The Hann main lobe spills into neighbouring bins, including at the boundaries.
    assert.equal(middle[expectedBin < 128 ? expectedBin + 2 : expectedBin - 2], 0);
  };
  inspect(i => Math.sin(2 * Math.PI * 1000 * i / 16000), 32);
  inspect(() => 1, 0);
  inspect(i => (-1) ** i, 256);
});

test("bounds output and computation while preserving transients and exact last sample", () => {
  const pcm = new Float32Array(600 * 16000 - 11);
  pcm[42] = -0.95;
  pcm[43] = 0.99;
  pcm[44] = NaN;
  pcm[45] = Infinity;
  const spec = computeAudioVisuals(pcm);
  assert.equal(spec.spectrum.length, 1024 * 257);
  assert.equal(spec.edges.at(-1), pcm.length);
  assert.ok(spec.framesUsed <= 4096);
  assert.ok(spec.framesUsed < spec.frameCount);
  assert.ok(spec.envelope[0] < -0.94 && spec.envelope[1] > 0.98);
  assert.deepEqual([...computeAudioVisuals(new Float32Array([NaN, 0, Infinity])).spectrum], Array(257).fill(0));
  assert.equal(computeAudioVisuals(new Float32Array()).columns, 0);
  assert.throws(() => computeAudioVisuals(pcm, { maxColumns: 1025 }), /budget/);
});

test("worker fallback computes focused audio and aborts obsolete work", async () => {
  const pcm = new Float32Array(16000 * 4);
  const signal = new AbortController().signal;
  const focused = await loadAudioVisuals(pcm, { start: 100, end: 2300 }, signal);
  assert.equal(focused.edges.at(-1), 2200);
  assert.equal(focused.framesUsed, focused.frameCount);
  const controller = new AbortController();
  const pending = loadAudioVisuals(pcm, { start: 0, end: pcm.length }, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
});
