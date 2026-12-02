import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BITMIND_PREDEFINED_CONFIG,
  isBitMindSupportedMedia,
  normalizeBitMindResult,
  submitBitMindMedia,
  validateBitMindApiKey,
} from "../src/services/bitmind.ts";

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

test("normalizeBitMindResult maps BitMind image and video responses accurately", () => {
  const aiImage = normalizeBitMindResult(
    { isAI: true, confidence: 0.91, similarity: 0.87, model: "bitmind-oracle-v1" },
    "image",
    140
  );
  assert.equal(aiImage.providerName, "BitMind Oracle");
  assert.equal(aiImage.endpoint, BITMIND_PREDEFINED_CONFIG.imageEndpoint);
  assert.equal(aiImage.mediaType, "image");
  assert.equal(aiImage.verdict, "likely_ai");
  assert.equal(aiImage.confidence, 0.91);
  assert.equal(aiImage.similarity, 0.87);
  assert.equal(aiImage.model, "bitmind-oracle-v1");
  assert.equal(aiImage.processingMs, 140);

  // Supports 0-100 confidence scale without misclassifying authentic media as fake
  const realImage = normalizeBitMindResult({ isAI: false, confidence: 88 }, "image", 90);
  assert.equal(realImage.verdict, "likely_not_ai");
  assert.equal(realImage.confidence, 0.88);
  assert.equal(realImage.isAI, false);

  // Borderline low confidence -> uncertain
  const borderline = normalizeBitMindResult({ isAI: true, confidence: 0.45 }, "image", 50);
  assert.equal(borderline.verdict, "uncertain");

  // Video label/prediction fallback
  const aiVideo = normalizeBitMindResult({ label: "synthetic", score: 0.82 }, "video", 250);
  assert.equal(aiVideo.providerName, "BitMind Video Oracle");
  assert.equal(aiVideo.endpoint, BITMIND_PREDEFINED_CONFIG.videoEndpoint);
  assert.equal(aiVideo.mediaType, "video");
  assert.equal(aiVideo.verdict, "likely_ai");
  assert.equal(aiVideo.confidence, 0.82);
  assert.match(aiVideo.explanation || "", /82\.0% confidence/);
});

test("normalizeBitMindResult rejects unsupported media types and malformed payloads", () => {
  assert.throws(() => normalizeBitMindResult({ isAI: true }, "audio", 10), /image and video/i);
  assert.throws(() => normalizeBitMindResult(null, "image", 10), /invalid response/i);
  assert.throws(() => normalizeBitMindResult([], "image", 10), /invalid response/i);
  assert.throws(() => normalizeBitMindResult({ confidence: 0.8 }, "image", 10), /usable AI verdict/i);
});

test("submitBitMindMedia dispatches trimmed API key to image/video uploaders and propagates errors safely", async () => {
  const imageFile = new File(["png"], "photo.png", { type: "image/png" });
  const videoFile = new File(["mp4"], "clip.mp4", { type: "video/mp4" });
  const seen = [];

  const uploaders = {
    image: async (file, key, onProgress) => {
      seen.push({ kind: "image", file, key });
      onProgress?.(0.5);
      onProgress?.(1);
      return { isAI: false, confidence: 0.94 };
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
  assert.equal(vidResult.mediaType, "video");
  assert.equal(seen[1].kind, "video");
  assert.equal(seen[1].key, "bm_video_key");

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
