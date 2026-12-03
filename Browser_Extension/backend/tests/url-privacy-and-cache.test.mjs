import test from "node:test";
import assert from "node:assert/strict";
import { installChromeMock } from "./chrome-mock.mjs";

const { store, runtime } = installChromeMock();
const {
  sanitizeSourceUrl,
  makeCacheKey,
  migrateStorageIfNeeded,
  saveVideoHistory
} = await import("../background.js");

test("sanitizeSourceUrl: removes credentials, queries, and fragments from URLs", () => {
  const dirty = "https://user:secret123@example.com:8080/media/video.mp4?token=xyz987&signature=abc123#timestamp=42";
  const clean = sanitizeSourceUrl(dirty);
  assert.equal(clean, "https://example.com:8080/media/video.mp4");
  assert.ok(!clean.includes("user"));
  assert.ok(!clean.includes("secret123"));
  assert.ok(!clean.includes("token"));
  assert.ok(!clean.includes("signature"));
  assert.ok(!clean.includes("#timestamp"));
});

test("sanitizeSourceUrl: redacts sensitive path tokens", () => {
  const tokenPath = "https://cdn.example.com/auth/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/stream.m3u8";
  const sanitized = sanitizeSourceUrl(tokenPath);
  assert.ok(sanitized.includes("/auth/[redacted]"));
  assert.ok(!sanitized.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
});

test("sanitizeSourceUrl: rejects non-http/https protocols", () => {
  assert.equal(sanitizeSourceUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeSourceUrl("file:///etc/passwd"), "");
  assert.equal(sanitizeSourceUrl("data:text/html,<html>"), "");
});

test("makeCacheKey: produces opaque sha256 cache keys without embedding raw URLs", async () => {
  const settings = { activeProvider: "bitmind" };
  const rawUrl = "https://cdn.example.com/images/scan.png?token=super-secret-key-12345";
  const key = await makeCacheKey(rawUrl, settings, "bitmind");

  assert.ok(key.startsWith("bitmind:"));
  assert.ok(key.includes(":sha256:"));
  assert.ok(!key.includes("token="));
  assert.ok(!key.includes("super-secret-key-12345"));
  assert.ok(!key.includes("https://cdn.example.com"));
});

test("migrateStorageIfNeeded: removes legacy raw-URL cache keys and sanitizes history", async () => {
  // Setup legacy storage state (schemaVersion 1 / undefined)
  store.storageSchemaVersion = 1;
  store.detectionCache = {
    "bitmind:0:https://example.com/leak.jpg?token=secret": { time: Date.now(), response: { isAI: true } },
    "bitmind:0:sha256:abcdef1234567890": { time: Date.now(), response: { isAI: false } }
  };
  store.videoDetectionCache = {
    "bitmind:0:url:https://example.com/video.mp4?sig=secret": { cachedAt: Date.now(), data: { isAI: true } },
    "bitmind:0:url:sha256:abcdef1234567890": { cachedAt: Date.now(), data: { isAI: false } }
  };
  store.recentDetections = [
    { time: Date.now(), source: "https://user:pass@example.com/page?query=leak#tag", isAI: true },
    { time: Date.now(), source: "Uploaded image", isAI: false }
  ];
  store.videoDetectionHistory = [
    { id: "v1", sourceUrl: "https://example.com/watch?auth=secrettoken123", isAI: true }
  ];

  await migrateStorageIfNeeded();

  assert.equal(store.storageSchemaVersion, 2);
  // Verify raw-URL keys are removed
  assert.equal(store.detectionCache["bitmind:0:https://example.com/leak.jpg?token=secret"], undefined);
  assert.ok(store.detectionCache["bitmind:0:sha256:abcdef1234567890"]);

  assert.equal(store.videoDetectionCache["bitmind:0:url:https://example.com/video.mp4?sig=secret"], undefined);
  assert.ok(store.videoDetectionCache["bitmind:0:url:sha256:abcdef1234567890"]);

  // Verify history is sanitized
  assert.equal(store.recentDetections[0].source, "https://example.com/page");
  assert.equal(store.recentDetections[1].source, "Uploaded image");
  assert.equal(store.videoDetectionHistory[0].sourceUrl, "https://example.com/watch");
});

test("migrateStorageIfNeeded: cleans legacy uppercase HTTP:// and HTTPS:// cache keys and history URLs", async () => {
  store.storageSchemaVersion = 1;
  store.detectionCache = {
    "bitmind:0:HTTP://example.com/leak.jpg?token=secret": { time: Date.now(), response: { isAI: true } },
    "HTTPS://example.com/direct.jpg?sig=1": { time: Date.now(), response: { isAI: true } },
    "bitmind:0:sha256:safe123": { time: Date.now(), response: { isAI: false } }
  };
  store.videoDetectionCache = {
    "bitmind:0:url:HTTPS://example.com/video.mp4?sig=secret": { cachedAt: Date.now(), data: { isAI: true } },
    "bitmind:0:url:sha256:safe456": { cachedAt: Date.now(), data: { isAI: false } }
  };
  store.recentDetections = [
    { time: Date.now(), source: "HTTPS://user:pass@example.com/UPPER?token=abc#frag", isAI: true }
  ];
  store.videoDetectionHistory = [
    { id: "v-upper", sourceUrl: "HTTP://example.com/watch?v=123&token=secret", isAI: false }
  ];

  await migrateStorageIfNeeded();

  assert.equal(store.detectionCache["bitmind:0:HTTP://example.com/leak.jpg?token=secret"], undefined);
  assert.equal(store.detectionCache["HTTPS://example.com/direct.jpg?sig=1"], undefined);
  assert.ok(store.detectionCache["bitmind:0:sha256:safe123"]);
  assert.equal(store.videoDetectionCache["bitmind:0:url:HTTPS://example.com/video.mp4?sig=secret"], undefined);
  assert.ok(store.videoDetectionCache["bitmind:0:url:sha256:safe456"]);
  assert.equal(store.recentDetections[0].source, "https://example.com/UPPER");
  assert.equal(store.videoDetectionHistory[0].sourceUrl, "http://example.com/watch");
});

test("saveVideoHistory: preserves distinct query-parameterized videos sharing a base path while sanitizing URLs", async () => {
  store.videoDetectionHistory = [];

  await saveVideoHistory({
    title: "Video Alpha",
    rawSourceUrl: "https://www.youtube.com/watch?v=alpha&token=secret1",
    verdict: "likely_ai",
    isAI: true,
    confidence: 0.91,
    provider: "bitmind"
  });
  await saveVideoHistory({
    title: "Video Beta",
    rawSourceUrl: "https://www.youtube.com/watch?v=beta&token=secret2",
    verdict: "likely_not_ai",
    isAI: false,
    confidence: 0.88,
    provider: "bitmind"
  });

  assert.equal(store.videoDetectionHistory.length, 2, "Distinct /watch?v=... scans must not overwrite each other");
  assert.equal(store.videoDetectionHistory[0].title, "Video Beta");
  assert.equal(store.videoDetectionHistory[1].title, "Video Alpha");
  assert.ok(store.videoDetectionHistory.every(h => h.sourceUrl === "https://www.youtube.com/watch"));
  assert.ok(!JSON.stringify(store.videoDetectionHistory).includes("secret1"));
  assert.ok(!JSON.stringify(store.videoDetectionHistory).includes("secret2"));

  // Re-scanning Video Alpha replaces Alpha without deleting Beta
  await saveVideoHistory({
    title: "Video Alpha Updated",
    rawSourceUrl: "https://www.youtube.com/watch?v=alpha&token=secret1",
    verdict: "likely_ai",
    isAI: true,
    confidence: 0.95,
    provider: "bitmind"
  });
  assert.equal(store.videoDetectionHistory.length, 2);
  assert.equal(store.videoDetectionHistory[0].title, "Video Alpha Updated");
  assert.equal(store.videoDetectionHistory[1].title, "Video Beta");
});
