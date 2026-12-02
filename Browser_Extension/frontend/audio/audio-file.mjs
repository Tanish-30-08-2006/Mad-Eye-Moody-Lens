import { MAX_AUDIO_SECONDS, SAMPLE_RATE } from "./audio-report.mjs";
import { MAX_BYTES } from "../../backend/providers/moodylens-client.js";
import { isProfileSelection, resolveCustomProfile } from "../../backend/providers/profile-registry.js";

const AUDIO_EXTENSION = /\.(wav|mp3|m4a|webm|ogg|flac|aac)$/i;

// A replaced file may still be decoding. Only one decoder holds buffers at a time.
let decoding = Promise.resolve();

export function validateAudioFile(file) {
  if (!file.type.startsWith("audio/") && !AUDIO_EXTENSION.test(file.name)) {
    throw new Error("Choose an audio file such as WAV, MP3, M4A, WebM, OGG, or FLAC.");
  }
  if (!file.size || file.size > MAX_BYTES.audio) {
    throw new Error("Choose a non-empty audio file up to 25 MB.");
  }
}

export function selectedAudioProfileChanged(change, provider) {
  if (!change || (provider !== "custom" && !isProfileSelection(provider))) return false;
  const previous = resolveCustomProfile({ audioProfiles: change.oldValue }, "audio", provider);
  const next = resolveCustomProfile({ audioProfiles: change.newValue }, "audio", provider);
  // The first successful analysis may mark a profile verified without changing its settings.
  return previous?.id !== next?.id || previous?.updatedAt !== next?.updatedAt || previous?.enabled !== next?.enabled;
}

export function decodeAudioFile(file, signal) {
  const job = decoding.then(async () => {
    signal.throwIfAborted();
    validateAudioFile(file);
    const bytes = await file.arrayBuffer();
    signal.throwIfAborted();
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    try {
      const audio = await context.decodeAudioData(bytes);
      signal.throwIfAborted();
      if (!audio.length || audio.length > MAX_AUDIO_SECONDS * SAMPLE_RATE || audio.sampleRate !== SAMPLE_RATE) {
        throw new Error("Decoded audio must be no longer than 10 minutes at 16 kHz.");
      }
      return audio.getChannelData(0);
    } finally {
      await context.close();
    }
  });
  decoding = job.then(() => {}, () => {});
  return job;
}

export function encodeAudioPcm(pcm) {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  if (typeof bytes.toBase64 === "function") return bytes.toBase64();
  const chunks = [];
  // Keep chunk boundaries divisible by three so only the last one needs padding.
  for (let offset = 0; offset < bytes.length; offset += 8190) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 8190))));
  }
  return chunks.join("");
}
