/**
 * audio-visuals.mjs
 * =================
 * Local waveform and 0–8 kHz STFT spectrogram renderer for uploaded audio files,
 * with per-window timeline scores overlaid (GitHub Issue #57).
 */

"use strict";

function hannWindow(size) {
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
  }
  return win;
}

/** In-place iterative Radix-2 Cooley-Tukey FFT (size must be a power of 2). */
export function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

export function computeWaveformEnvelope(pcm, bucketCount = 160) {
  if (!pcm || !pcm.length) return [];
  const count = Math.max(1, Math.min(bucketCount, pcm.length));
  const step = pcm.length / count;
  const buckets = [];
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(pcm.length, Math.max(start + 1, Math.floor((b + 1) * step)));
    let min = 1;
    let max = -1;
    for (let i = start; i < end; i++) {
      const v = pcm[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    buckets.push([Number(min.toFixed(4)), Number(max.toFixed(4))]);
  }
  return buckets;
}

export function computeStftSpectrogram(pcm, sampleRate = 16000, fftSize = 512, maxFrames = 160) {
  if (!pcm || pcm.length < fftSize) {
    return { frames: 0, bins: fftSize / 2 + 1, freqMaxHz: sampleRate / 2, minDb: -90, maxDb: 0, dbRows: [] };
  }
  const win = hannWindow(fftSize);
  const bins = fftSize / 2 + 1;
  const available = pcm.length - fftSize;
  const frameCount = Math.max(1, Math.min(maxFrames, Math.floor(available / 128) + 1));
  const hop = frameCount > 1 ? Math.max(1, Math.floor(available / (frameCount - 1))) : fftSize;

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const dbRows = [];
  let minDb = Infinity;
  let maxDb = -Infinity;

  for (let f = 0; f < frameCount; f++) {
    const offset = Math.min(available, f * hop);
    for (let i = 0; i < fftSize; i++) {
      re[i] = pcm[offset + i] * win[i];
      im[i] = 0;
    }
    fftInPlace(re, im);
    const row = new Float32Array(bins);
    for (let k = 0; k < bins; k++) {
      const mag = Math.hypot(re[k], im[k]) / (fftSize * 0.5);
      const db = 20 * Math.log10(mag + 1e-6);
      row[k] = db;
      if (db < minDb) minDb = db;
      if (db > maxDb) maxDb = db;
    }
    dbRows.push(row);
  }
  if (!Number.isFinite(minDb)) minDb = -90;
  if (!Number.isFinite(maxDb) || maxDb <= minDb) maxDb = minDb + 1;
  return { frames: dbRows.length, bins, freqMaxHz: sampleRate / 2, minDb, maxDb, dbRows };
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
  return { fill: "rgba(74, 222, 128, 0.12)", stroke: "#4ade80" };
}

function drawTimelineOverlay(ctx, width, height, timeline, durationSec) {
  if (!Array.isArray(timeline) || !timeline.length || !durationSec || durationSec <= 0) return;
  ctx.save();
  ctx.font = "10px monospace";
  for (const w of timeline) {
    const start = typeof w.start_sec === "number" ? w.start_sec : 0;
    const end = typeof w.end_sec === "number" ? w.end_sec : durationSec;
    const x0 = Math.max(0, Math.min(width, (start / durationSec) * width));
    const x1 = Math.max(x0 + 2, Math.min(width, (end / durationSec) * width));
    const { fill, stroke } = windowColors(w);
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

export function renderAudioVisuals({ pcm, sampleRate = 16000, timeline = [], durationSec = 0, waveformCanvas, spectrogramCanvas }) {
  const envelope = computeWaveformEnvelope(pcm, 160);
  const spec = computeStftSpectrogram(pcm, sampleRate, 512, 160);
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
