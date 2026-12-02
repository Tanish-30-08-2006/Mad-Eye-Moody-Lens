import { loadAudioVisuals, MIN_DB } from "./audio-visuals.mjs";

function rgb(hex) {
  const value = Number.parseInt(hex.trim().slice(1), 16);
  return [value >> 16 & 255, value >> 8 & 255, value & 255];
}

function spectrogramImage(spec, colors) {
  const { columns, bins, spectrum } = spec;
  const stops = ["--ink", "--blue", "--blue-soft", "--on-ink"].map(key => rgb(colors.getPropertyValue(key)));
  const palette = Array.from({ length: 256 }, (_, index) => {
    const position = index / 255 * (stops.length - 1);
    const segment = Math.min(Math.floor(position), stops.length - 2);
    return stops[segment].map((channel, i) => channel + (stops[segment + 1][i] - channel) * (position - segment));
  });
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = bins;
  const context = canvas.getContext("2d");
  const image = context.createImageData(columns, bins);
  for (let bin = 0; bin < bins; bin++) {
    for (let column = 0; column < columns; column++) {
      const pixel = ((bins - bin - 1) * columns + column) * 4;
      image.data.set(palette[spectrum[column * bins + bin]], pixel);
      image.data[pixel + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function paintCanvas(canvas, paint) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.min(2048, Math.ceil(width * scale));
  canvas.height = Math.min(512, Math.ceil(height * scale));
  paint(canvas.getContext("2d"), canvas.width, canvas.height);
}

export function mountAudioPlots(root, pcm, signal) {
  const waveform = root.querySelector("#audioWaveform");
  const spectrogram = root.querySelector("#audioSpectrogram");
  const status = root.querySelector("#audioPlotsStatus");
  const colors = getComputedStyle(root);
  let job, data, image;

  function paint() {
    if (!data) return;
    const { columns, bins, edges, envelope } = data;
    const length = edges[columns];
    paintCanvas(waveform, (ctx, width, height) => {
      const mid = height / 2;
      ctx.fillStyle = colors.getPropertyValue("--hairline-strong").trim();
      ctx.fillRect(0, mid, width, 1);
      ctx.fillStyle = colors.getPropertyValue("--blue").trim();
      for (let column = 0; column < columns; column++) {
        const x = edges[column] / length * width;
        const next = edges[column + 1] / length * width;
        const high = mid - envelope[column * 2 + 1] * (mid - 2);
        const low = mid - envelope[column * 2] * (mid - 2);
        ctx.fillRect(x, high, Math.max(1, next - x), Math.max(1, low - high));
      }
    });
    paintCanvas(spectrogram, (ctx, width, height) => {
      ctx.imageSmoothingEnabled = false;
      for (let column = 0; column < columns; column++) {
        const x = Math.round(edges[column] / length * width);
        const next = Math.round(edges[column + 1] / length * width);
        if (next > x) ctx.drawImage(image, column, 0, 1, bins, x, 0, next - x, height);
      }
    });
  }

  const observer = new ResizeObserver(paint);
  observer.observe(waveform);
  observer.observe(spectrogram);
  window.addEventListener("resize", paint, { signal });
  signal.addEventListener("abort", () => {
    observer.disconnect();
    data = image = null;
    waveform.width = spectrogram.width = 1;
    waveform.height = spectrogram.height = 1;
  }, { once: true });

  async function setRange(range) {
    job?.abort();
    job = new AbortController();
    const current = AbortSignal.any([job.signal, signal]);
    data = image = null;
    waveform.width = spectrogram.width = 1;
    status.textContent = "Computing acoustic plots…";
    try {
      const visuals = await loadAudioVisuals(pcm, range, current);
      current.throwIfAborted();
      image = spectrogramImage(visuals, colors);
      data = visuals;
      paint();
      status.textContent = visuals.framesUsed < visuals.frameCount
        ? `Sampled overview · ${visuals.framesUsed.toLocaleString()} of ${visuals.frameCount.toLocaleString()} STFT frames · ${MIN_DB} to 0 dBFS`
        : `8 ms STFT hop · ${MIN_DB} to 0 dBFS`;
    } catch {
      if (!current.aborted) status.textContent = "Acoustic plots unavailable.";
    }
  }

  return { setRange };
}
