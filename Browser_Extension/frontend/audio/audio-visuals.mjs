// Radix-2 FFT adapted from PR #231. The display samples the nominal STFT grid.
import { MAX_AUDIO_SECONDS, SAMPLE_RATE } from "./audio-report.mjs";

export const FFT_SIZE = 512;
export const STFT_HOP = 128;
export const DISPLAY_COLUMNS = 1024;
export const MIN_DB = -80;
const MAX_FRAMES_PER_COLUMN = 4;

function validateFftSize(size) {
  if (!Number.isInteger(size) || size < 2 || size > FFT_SIZE || (size & (size - 1)) !== 0) {
    throw new RangeError("FFT size must be a power of two from 2 to 512.");
  }
}

export function hannWindow(size) {
  validateFftSize(size);
  // Periodic Hann (the omitted final coefficient belongs to the next period).
  return Float64Array.from({ length: size }, (_, i) => 0.5 * (1 - Math.cos(2 * Math.PI * i / size)));
}

export function fftInPlace(real, imaginary) {
  const n = real.length;
  validateFftSize(n);
  if (imaginary.length !== n) throw new RangeError("FFT buffers must have equal lengths.");

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const re = real[i], im = imaginary[i];
      real[i] = real[j];
      imaginary[i] = imaginary[j];
      real[j] = re;
      imaginary[j] = im;
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const angle = -2 * Math.PI / size;
    const stepRe = Math.cos(angle), stepIm = Math.sin(angle);
    for (let offset = 0; offset < n; offset += size) {
      let twiddleRe = 1, twiddleIm = 0;
      for (let k = 0; k < half; k++) {
        const a = offset + k, b = a + half;
        const re = real[b] * twiddleRe - imaginary[b] * twiddleIm;
        const im = real[b] * twiddleIm + imaginary[b] * twiddleRe;
        real[b] = real[a] - re;
        imaginary[b] = imaginary[a] - im;
        real[a] += re;
        imaginary[a] += im;
        const nextRe = twiddleRe * stepRe - twiddleIm * stepIm;
        twiddleIm = twiddleRe * stepIm + twiddleIm * stepRe;
        twiddleRe = nextRe;
      }
    }
  }
}

function sample(pcm, i) {
  const value = pcm[i];
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

// Generator lets the worker run synchronously and the fallback yield every batch.
export function* audioVisualSteps(pcm, { fftSize = FFT_SIZE, maxColumns = DISPLAY_COLUMNS, framesPerColumn = MAX_FRAMES_PER_COLUMN } = {}) {
  validateFftSize(fftSize);
  if (!(pcm instanceof Float32Array) || pcm.length > MAX_AUDIO_SECONDS * SAMPLE_RATE
    || !Number.isInteger(maxColumns) || maxColumns < 1 || maxColumns > DISPLAY_COLUMNS
    || !Number.isInteger(framesPerColumn) || framesPerColumn < 1 || framesPerColumn > MAX_FRAMES_PER_COLUMN) {
    throw new RangeError("Audio visualization budget exceeded.");
  }
  const frameCount = Math.ceil(pcm.length / STFT_HOP);
  const columns = Math.min(frameCount, maxColumns);
  const bins = fftSize / 2 + 1;
  const edges = new Uint32Array(columns + 1);
  const envelope = new Float32Array(columns * 2);
  const spectrum = new Uint8Array(columns * bins);
  const window = hannWindow(fftSize);
  const coherentGain = window.reduce((sum, value) => sum + value, 0);
  const real = new Float64Array(fftSize), imaginary = new Float64Array(fftSize);
  const peak = new Float64Array(bins);
  let framesUsed = 0;

  for (let column = 0; column < columns; column++) {
    const firstFrame = Math.floor(column * frameCount / columns);
    const nextFrame = Math.floor((column + 1) * frameCount / columns);
    const start = firstFrame * STFT_HOP;
    const end = Math.min(nextFrame * STFT_HOP, pcm.length);
    edges[column] = start;
    let low = 1, high = -1;
    for (let i = start; i < end; i++) {
      const value = sample(pcm, i);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    envelope[column * 2] = low;
    envelope[column * 2 + 1] = high;

    peak.fill(0);
    const count = Math.min(framesPerColumn, nextFrame - firstFrame);
    framesUsed += count;
    for (let i = 0; i < count; i++) {
      const frame = firstFrame + (count === 1 ? Math.floor((nextFrame - firstFrame - 1) / 2)
        : Math.round(i * (nextFrame - firstFrame - 1) / (count - 1)));
      const offset = frame * STFT_HOP - fftSize / 2;
      imaginary.fill(0);
      for (let j = 0; j < fftSize; j++) real[j] = sample(pcm, offset + j) * window[j];
      fftInPlace(real, imaginary);
      for (let bin = 0; bin < bins; bin++) {
        // Single-sided amplitude. DC and Nyquist have no mirror bin.
        const sided = bin === 0 || bin === bins - 1 ? 1 : 2;
        const magnitude = sided * Math.hypot(real[bin], imaginary[bin]) / coherentGain;
        peak[bin] = Math.max(peak[bin], magnitude);
      }
    }
    for (let bin = 0; bin < bins; bin++) {
      const db = 20 * Math.log10(Math.max(1e-8, peak[bin]));
      spectrum[column * bins + bin] = Math.round(255 * (Math.max(MIN_DB, Math.min(0, db)) / -MIN_DB + 1));
    }
    if ((column + 1) % 16 === 0) yield;
  }
  edges[columns] = pcm.length;
  return { columns, bins, edges, envelope, spectrum, framesUsed, frameCount };
}

export function computeAudioVisuals(pcm, options) {
  const steps = audioVisualSteps(pcm, options);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

export async function loadAudioVisuals(pcm, { start, end }, signal) {
  signal.throwIfAborted();
  try {
    const worker = new Worker(new URL("./audio-visuals-worker.mjs", import.meta.url), { type: "module" });
    let abort;
    try {
      return await new Promise((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data);
        worker.onerror = () => reject(new Error("Audio visualization worker unavailable."));
        const slice = pcm.slice(start, end);
        worker.postMessage(slice, [slice.buffer]);
      });
    } finally {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
  } catch {
    signal.throwIfAborted();
    // ponytail: lower overview resolution when workers are blocked. Focus still uses the same grid.
    const steps = audioVisualSteps(pcm.subarray(start, end), { maxColumns: 256, framesPerColumn: 1 });
    for (;;) {
      signal.throwIfAborted();
      const result = steps.next();
      if (result.done) return result.value;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
}
