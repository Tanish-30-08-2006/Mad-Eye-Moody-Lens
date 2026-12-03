import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BITMIND_PREDEFINED_CONFIG,
  BITMIND_PROFILE_ID,
  isBitMindSupportedMedia,
  normalizeBitMindResult,
  parseBitMindLabel,
  submitBitMindMedia,
  validateBitMindApiKey,
} from "../src/services/bitmind.ts";
import {
  DEFAULT_SELECTIONS,
  persistRegistrySnapshot,
  PROFILES_LOCAL_KEY,
  PROFILES_SESSION_KEY,
  SELECTIONS_KEY,
} from "../src/services/externalRegistry.ts";
import {
  createExternalHistoryEntry,
  normalizeHistoryEntry,
} from "../src/services/historyEntries.ts";

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test("BITMIND_PREDEFINED_CONFIG uses verified Oracle endpoints and non-secret headers", () => {
  assert.equal(BITMIND_PREDEFINED_CONFIG.providerId, "bitmind");
  assert.equal(BITMIND_PREDEFINED_CONFIG.imageEndpoint, "https://api.bitmind.ai/oracle/v1/34/detect-image");
  assert.equal(BITMIND_PREDEFINED_CONFIG.videoEndpoint, "https://api.bitmind.ai/oracle/v1/34/detect-video");
  assert.equal(
    BITMIND_PREDEFINED_CONFIG.videoUploadUrlEndpoint,
    "https://api.bitmind.ai/oracle/v1/34/get-video-upload-url"
  );
  assert.equal(BITMIND_PREDEFINED_CONFIG.applicationHeaderName, "x-bitmind-application");
  assert.equal(BITMIND_PREDEFINED_CONFIG.applicationHeaderValue, "oracle-api");
  assert.deepEqual(BITMIND_PREDEFINED_CONFIG.supportedMediaTypes, ["image", "video"]);
  assert.equal(isBitMindSupportedMedia("image"), true);
  assert.equal(isBitMindSupportedMedia("video"), true);
  assert.equal(isBitMindSupportedMedia("audio"), false);
});

test("validateBitMindApiKey validates empty, whitespace, newline, and oversized keys", () => {
  assert.equal(validateBitMindApiKey("  bm_test_key_123  "), "bm_test_key_123");
  assert.throws(() => validateBitMindApiKey(""), /enter your BitMind API key/i);
  assert.throws(() => validateBitMindApiKey("   "), /enter your BitMind API key/i);
  assert.throws(() => validateBitMindApiKey("bad\nkey"), /valid BitMind API key/i);
  assert.throws(() => validateBitMindApiKey("x".repeat(513)), /valid BitMind API key/i);
});

test("parseBitMindLabel handles valid, negated, ambiguous, and processing labels accurately", () => {
  assert.equal(parseBitMindLabel("not_ai"), false);
  assert.equal(parseBitMindLabel("non-ai"), false);
  assert.equal(parseBitMindLabel("human (no ai)"), false);
  assert.equal(parseBitMindLabel("real"), false);
  assert.equal(parseBitMindLabel("authentic"), false);

  assert.equal(parseBitMindLabel("fake"), true);
  assert.equal(parseBitMindLabel("synthetic"), true);
  assert.equal(parseBitMindLabel("AI-generated"), true);

  for (const invalid of ["uncertain", "processing", "pending", "unknown", "inconclusive", "real or fake", ""]) {
    assert.throws(() => parseBitMindLabel(invalid), /verdict label/i);
  }
});

test("normalizeBitMindResult maps BitMind image and video responses to full ExternalAnalysisResult", () => {
  const aiImage = normalizeBitMindResult(
    { isAI: true, confidence: 0.91, similarity: 0.87, model: "bitmind-oracle-v1" },
    "image",
    140,
    "photo.png"
  );
  assert.ok(aiImage.id.startsWith("bitmind-"));
  assert.equal(aiImage.modality, "image");
  assert.equal(aiImage.profileId, BITMIND_PROFILE_ID);
  assert.equal(aiImage.providerName, "BitMind Oracle");
  assert.equal(aiImage.endpoint, BITMIND_PREDEFINED_CONFIG.imageEndpoint);
  assert.equal(aiImage.mediaType, "image");
  assert.equal(aiImage.fileName, "photo.png");
  assert.equal(aiImage.verdict, "likely_ai");
  assert.equal(aiImage.confidence, 0.91);
  assert.equal(aiImage.aiProbability, 0.91);
  assert.equal(aiImage.similarity, 0.87);
  assert.equal(aiImage.model, "bitmind-oracle-v1");
  assert.equal(aiImage.processingMs, 140);

  // Supports 0-100 confidence scale and computes inverted aiProbability for real media
  const realImage = normalizeBitMindResult({ isAI: false, confidence: 88 }, "image", 90);
  assert.equal(realImage.verdict, "likely_not_ai");
  assert.equal(realImage.confidence, 0.88);
  assert.equal(realImage.aiProbability, 0.12);
  assert.equal(realImage.isAI, false);

  // Negated labels (not_ai, non-ai, human (no ai)) must resolve as authentic, never AI
  const negatedVideo = normalizeBitMindResult({ label: "human (no ai)", confidence: 0.85 }, "video", 120);
  assert.equal(negatedVideo.isAI, false);
  assert.equal(negatedVideo.verdict, "likely_not_ai");

  // Borderline low confidence -> uncertain
  const borderline = normalizeBitMindResult({ isAI: true, confidence: 0.45 }, "image", 50);
  assert.equal(borderline.verdict, "uncertain");

  // Video label/prediction fallback
  const aiVideo = normalizeBitMindResult({ label: "synthetic", score: 0.82 }, "video", 250, "clip.mp4");
  assert.equal(aiVideo.modality, "video");
  assert.equal(aiVideo.profileId, BITMIND_PROFILE_ID);
  assert.equal(aiVideo.providerName, "BitMind Video Oracle");
  assert.equal(aiVideo.endpoint, BITMIND_PREDEFINED_CONFIG.videoEndpoint);
  assert.equal(aiVideo.mediaType, "video");
  assert.equal(aiVideo.videoAnalysisMode, "direct_video");
  assert.equal(aiVideo.verdict, "likely_ai");
  assert.equal(aiVideo.confidence, 0.82);
  assert.match(aiVideo.explanation || "", /82\.0% confidence/);
});

test("normalizeBitMindResult rejects unsupported media types, ambiguous labels, and malformed payloads", () => {
  assert.throws(() => normalizeBitMindResult({ isAI: true }, "audio", 10), /image and video/i);
  assert.throws(() => normalizeBitMindResult(null, "image", 10), /invalid response/i);
  assert.throws(() => normalizeBitMindResult([], "image", 10), /invalid response/i);
  assert.throws(() => normalizeBitMindResult({ confidence: 0.8 }, "image", 10), /usable AI verdict/i);
  assert.throws(() => normalizeBitMindResult({ label: "uncertain", confidence: 0.8 }, "video", 10), /verdict label/i);
  assert.throws(() => normalizeBitMindResult({ label: "processing" }, "video", 10), /verdict label/i);
});

test("submitBitMindMedia dispatches trimmed API key and BitMind results integrate with history without secrets", async () => {
  const imageFile = new File(["png"], "photo.png", { type: "image/png" });
  const videoFile = new File(["mp4"], "clip.mp4", { type: "video/mp4" });
  const seen = [];

  const uploaders = {
    image: async (file, key, onProgress) => {
      seen.push({ kind: "image", file, key });
      onProgress?.(0.5);
      onProgress?.(1);
      return { isAI: false, confidence: 0.94, secretEchoShouldStayOut: key };
    },
    video: async (file, key, onProgress) => {
      seen.push({ kind: "video", file, key });
      onProgress?.(1);
      return { isAI: true, confidence: 0.89 };
    },
  };

  const progressEvents = [];
  const imgResult = await submitBitMindMedia("image", imageFile, "  bm_live_key  ", uploaders, (f) =>
    progressEvents.push(f)
  );
  assert.equal(imgResult.verdict, "likely_not_ai");
  assert.equal(imgResult.confidence, 0.94);
  assert.deepEqual(progressEvents, [0.5, 1]);
  assert.equal(seen[0].kind, "image");
  assert.equal(seen[0].key, "bm_live_key");

  const vidResult = await submitBitMindMedia("video", videoFile, "bm_video_key", uploaders);
  assert.equal(vidResult.verdict, "likely_ai");
  assert.equal(vidResult.modality, "video");
  assert.equal(seen[1].kind, "video");
  assert.equal(seen[1].key, "bm_video_key");

  // History persistence strips rawResponse and retains clean BitMind metadata
  const historyEntry = createExternalHistoryEntry(imgResult, "photo.png");
  const normalizedEntry = normalizeHistoryEntry(JSON.parse(JSON.stringify(historyEntry)));
  assert.equal(normalizedEntry?.kind, "external");
  assert.equal(normalizedEntry?.externalResult?.modality, "image");
  assert.equal(normalizedEntry?.externalResult?.profileId, "bitmind");
  assert.equal(normalizedEntry?.externalResult?.verdict, "likely_not_ai");
  assert.equal(JSON.stringify(normalizedEntry).includes("bm_live_key"), false);

  // Ephemeral BitMind selection coexists with externalRegistry without persisting credentials
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  persistRegistrySnapshot(
    { profiles: [], selections: { ...DEFAULT_SELECTIONS, image: "bitmind", video: "bitmind" } },
    { local, session }
  );
  assert.equal(JSON.parse(local.getItem(SELECTIONS_KEY)).image, "bitmind");
  assert.equal(JSON.parse(local.getItem(PROFILES_LOCAL_KEY)).length, 0);
  assert.equal(JSON.parse(session.getItem(PROFILES_SESSION_KEY)).length, 0);

  // Empty API key fails before making any upload call
  let called = false;
  await assert.rejects(
    () =>
      submitBitMindMedia("image", imageFile, "   ", {
        image: async () => {
          called = true;
          return {};
        },
        video: async () => ({}),
      }),
    /enter your BitMind API key/i
  );
  assert.equal(called, false);

  // Unsupported media fails before upload
  await assert.rejects(() => submitBitMindMedia("audio", imageFile, "bm_key", uploaders), /image and video/i);

  // Provider/network errors propagate without exposing the key
  await assert.rejects(
    () =>
      submitBitMindMedia("image", imageFile, "bm_secret_should_not_leak", {
        image: async () => {
          throw new Error("BitMind rejected the API key. Check the key and try again.");
        },
        video: async () => ({}),
      }),
    (err) => {
      assert.match(err.message, /rejected the API key/);
      assert.equal(err.message.includes("bm_secret_should_not_leak"), false);
      return true;
    }
  );
});
