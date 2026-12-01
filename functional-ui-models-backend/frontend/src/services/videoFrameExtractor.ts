/**
 * Client-side video frame extraction and minimal probe media helpers
 * for external browser-dispatched API models.
 */

export interface ExtractedVideoFrame {
  timestamp: number;
  blob: Blob;
  file: File;
}

const DEFAULT_SAMPLE_COUNT = 3;

function waitForMediaEvent(
  video: HTMLVideoElement,
  event: "loadedmetadata" | "seeked" | "loadeddata",
  timeoutMs: number,
  action?: () => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener(event, onSuccess);
      video.removeEventListener("error", onError);
    };
    const onSuccess = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Browser could not decode the selected video for frame extraction."));
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Timed out reading video metadata or seeking frame."));
    }, timeoutMs);

    video.addEventListener(event, onSuccess, { once: true });
    video.addEventListener("error", onError, { once: true });
    if (action) {
      try {
        action();
      } catch (err) {
        if (!settled) {
          settled = true;
          cleanup();
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }
  });
}

/**
 * Extracts timestamped JPEG keyframes from a local video File using an offscreen
 * HTMLVideoElement and canvas. Preserves exact seek timestamps on every frame.
 */
export async function extractVideoFramesFromFile(
  file: File,
  sampleCount: number = DEFAULT_SAMPLE_COUNT
): Promise<ExtractedVideoFrame[]> {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("Video frame extraction requires a browser environment.");
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  try {
    await waitForMediaEvent(video, "loadedmetadata", 15000, () => {
      video.src = objectUrl;
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
    const count = Math.max(1, Math.min(8, Math.round(sampleCount)));
    const targets: number[] = [];
    if (count === 1 || duration <= 0.5) {
      targets.push(Number((duration * 0.5).toFixed(2)));
    } else {
      for (let i = 0; i < count; i++) {
        const frac = (i + 0.5) / count;
        targets.push(Number((duration * frac).toFixed(2)));
      }
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas for video frame extraction.");
    }

    const frames: ExtractedVideoFrame[] = [];
    for (const targetTime of targets) {
      const clamped = Math.max(0, Math.min(targetTime, duration));
      if (Math.abs(video.currentTime - clamped) > 0.05) {
        await waitForMediaEvent(video, "seeked", 5000, () => {
          video.currentTime = clamped;
        });
      } else if (video.readyState < 2) {
        await waitForMediaEvent(video, "loadeddata", 5000);
      }

      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        continue;
      }

      const scale = Math.min(1, 1280 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error("Failed to encode extracted video frame."))),
          "image/jpeg",
          0.88
        );
      });

      const ts = Number(video.currentTime.toFixed(2));
      const frameFile = new File([blob], `frame_${ts.toFixed(2)}s.jpg`, { type: "image/jpeg" });
      frames.push({ timestamp: ts, blob, file: frameFile });
    }

    if (frames.length === 0) {
      throw new Error("Could not extract any decodable frames from this video file.");
    }
    return frames;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates a tiny valid 16kHz 16-bit mono WAV file (~0.1s) for testing external audio endpoints.
 */
export function createTestWavFile(durationSec = 0.1, sampleRate = 16000): File {
  const numSamples = Math.max(160, Math.round(durationSec * sampleRate));
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  return new File([buffer], "probe-audio.wav", { type: "audio/wav" });
}
