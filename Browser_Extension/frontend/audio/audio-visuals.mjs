// Radix-2 FFT adapted from PR #231. The display samples the nominal STFT grid.
import { MAX_AUDIO_SECONDS, SAMPLE_RATE, scoreOrNull } from "./audio-report.mjs";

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

function envelopeBucket(pcm, start, end) {
  let low = 1, high = -1;
  for (let i = start; i < end; i++) {
    const value = sample(pcm, i);
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return [low, high];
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
    const [low, high] = envelopeBucket(pcm, start, end);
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

export async function loadAudioVisuals(pcm, { start, end }, signal, maxColumns = DISPLAY_COLUMNS) {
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
        worker.postMessage({ pcm: slice, maxColumns }, [slice.buffer]);
      });
    } finally {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
  } catch {
    signal.throwIfAborted();
    // ponytail: lower overview resolution when workers are blocked. Focus still uses the same grid.
    const steps = audioVisualSteps(pcm.subarray(start, end), { maxColumns: Math.min(256, maxColumns), framesPerColumn: 1 });
    for (;;) {
      signal.throwIfAborted();
      const result = steps.next();
      if (result.done) return result.value;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
}

export function computeWaveformEnvelope(pcm, bucketCount = 160) {
  if (!pcm?.length) return [];
  const count = Math.max(1, Math.min(DISPLAY_COLUMNS, Math.trunc(bucketCount), pcm.length));
  return Array.from({ length: count }, (_, i) => envelopeBucket(pcm,
    Math.floor(i * pcm.length / count), Math.floor((i + 1) * pcm.length / count)));
}

function spectrumForExport(data, sampleRate) {
  const { columns, bins, spectrum } = data;
  const dbRows = Array.from({ length: columns }, (_, i) =>
    Float32Array.from(spectrum.subarray(i * bins, (i + 1) * bins), value => MIN_DB - MIN_DB * value / 255));
  return { frames: columns, bins, freqMaxHz: sampleRate / 2, minDb: MIN_DB, maxDb: 0, dbRows };
}

export function computeStftSpectrogram(pcm, sampleRate = SAMPLE_RATE, fftSize = FFT_SIZE, maxFrames = 160) {
  const data = computeAudioVisuals(pcm ?? new Float32Array(), { fftSize, maxColumns: maxFrames });
  return spectrumForExport(data, sampleRate);
}

function heatColor(norm) {
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.35) {
    const u = t / 0.35;
    return [Math.round(13 + u * 18), Math.round(19 + u * 85), Math.round(32 + u * 130)];
  }
  if (t < 0.7) {
    const u = (t - 0.35) / 0.35;
    return [Math.round(31 + u * 214), Math.round(104 + u * 90), Math.round(162 - u * 120)];
  }
  const u = (t - 0.7) / 0.3;
  return [Math.round(245 + u * 10), Math.round(194 - u * 130), Math.round(42 - u * 20)];
}

function windowColors(win) {
  if (win?.category === "POSSIBLE_SYNTHETIC_SPEECH") {
    return { fill: "rgba(239, 68, 68, 0.22)", stroke: "#f87171" };
  }
  if (win?.category === "UNCERTAIN") {
    return { fill: "rgba(245, 158, 11, 0.20)", stroke: "#fbbf24" };
  }
  if (win?.category === "LIKELY_NATURAL") return { fill: "rgba(74, 222, 128, 0.12)", stroke: "#4ade80" };
  return null;
}

function drawTimelineOverlay(ctx, width, height, timeline, durationSec) {
  if (!Array.isArray(timeline) || !timeline.length || !durationSec || durationSec <= 0) return;
  ctx.save();
  ctx.font = "10px monospace";
  for (const w of timeline) {
    const colors = windowColors(w);
    const start = w?.start_sec, end = w?.end_sec;
    if (!colors || w.is_speech === false || scoreOrNull(w.p_spoof) === null
      || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > durationSec) continue;
    const x0 = (start / durationSec) * width;
    const x1 = (end / durationSec) * width;
    const { fill, stroke } = colors;
    ctx.fillStyle = fill;
    ctx.fillRect(x0, 0, x1 - x0, height);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, height);
    ctx.stroke();

    if (typeof w.p_spoof === "number" && Number.isFinite(w.p_spoof)) {
      const yScore = Math.max(8, Math.min(height - 4, height - w.p_spoof * (height - 14) - 4));
      ctx.fillStyle = stroke;
      ctx.fillRect(x0 + 2, yScore, Math.max(4, x1 - x0 - 4), 2);
      if (x1 - x0 >= 32) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(`${(w.p_spoof * 100).toFixed(0)}%`, x0 + 4, Math.max(11, yScore - 3));
      }
    }
  }
  ctx.restore();
}

export function renderAudioVisuals({ pcm, sampleRate = SAMPLE_RATE, timeline = [], durationSec = 0, waveformCanvas, spectrogramCanvas, data }) {
  const envelope = data
    ? Array.from({ length: data.columns }, (_, i) => [data.envelope[i * 2], data.envelope[i * 2 + 1]])
    : computeWaveformEnvelope(pcm);
  const spec = data ? spectrumForExport(data, sampleRate) : computeStftSpectrogram(pcm, sampleRate);
  const dur = durationSec > 0 ? durationSec : (pcm?.length ? pcm.length / sampleRate : 0);

  if (waveformCanvas && envelope.length) {
    const ctx = waveformCanvas.getContext("2d");
    const w = waveformCanvas.width;
    const h = waveformCanvas.height;
    ctx.fillStyle = "#0d1320";
    ctx.fillRect(0, 0, w, h);

    drawTimelineOverlay(ctx, w, h, timeline, dur);

    const mid = h / 2;
    const barW = w / envelope.length;
    ctx.fillStyle = "#60a5fa";
    for (let i = 0; i < envelope.length; i++) {
      const [min, max] = envelope[i];
      const yTop = mid - max * (mid - 6);
      const yBot = mid - min * (mid - 6);
      ctx.fillRect(i * barW, yTop, Math.max(1, barW - 0.5), Math.max(1, yBot - yTop));
    }
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px monospace";
    ctx.fillText("Waveform", 6, 12);
  }

  if (spectrogramCanvas && spec.frames > 0) {
    const ctx = spectrogramCanvas.getContext("2d");
    const w = spectrogramCanvas.width;
    const h = spectrogramCanvas.height;
    ctx.fillStyle = "#0d1320";
    ctx.fillRect(0, 0, w, h);

    const colW = w / spec.frames;
    const binH = h / spec.bins;
    const range = Math.max(1, spec.maxDb - spec.minDb);
    for (let f = 0; f < spec.frames; f++) {
      const row = spec.dbRows[f];
      const x = f * colW;
      for (let k = 0; k < spec.bins; k++) {
        const norm = (row[k] - spec.minDb) / range;
        const [r, g, b] = heatColor(norm);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        const y = h - (k + 1) * binH;
        ctx.fillRect(x, y, Math.ceil(colW), Math.ceil(binH));
      }
    }

    drawTimelineOverlay(ctx, w, h, timeline, dur);

    ctx.fillStyle = "rgba(13, 19, 32, 0.72)";
    ctx.fillRect(2, 2, 74, 14);
    ctx.fillRect(2, h - 16, 46, 14);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "10px monospace";
    ctx.fillText(`${Math.round(spec.freqMaxHz / 1000)} kHz STFT`, 5, 12);
    ctx.fillText("0 kHz", 5, h - 5);
  }

  return {
    sampleRate,
    freqRangeHz: [0, Math.round(sampleRate / 2)],
    fftSize: 512,
    waveformBins: envelope.length,
    spectrogramFrames: spec.frames,
    waveformEnvelope: envelope,
    waveformPng: waveformCanvas?.toDataURL?.("image/png") ?? null,
    spectrogramPng: spectrogramCanvas?.toDataURL?.("image/png") ?? null,
  };
}
