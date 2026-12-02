import assert from "node:assert/strict";
import { before, beforeEach, test } from "node:test";

import { installChromeMock } from "./chrome-mock.mjs";
import { checkImageProvider } from "../../frontend/image-batch.mjs";
import {
  LEGACY_IMAGE_PROFILE_ID,
  LEGACY_VIDEO_PROFILE_ID,
  migrateLegacyProfilesInStore,
  sanitizePublicProfile,
  selectionFromProfileId,
  validateProfileForModality,
} from "../providers/profile-registry.js";

const chromeMock = installChromeMock();
const { store, send, runtime } = chromeMock;

let routes = [];
const calls = [];
function route(match, handler) {
  routes.push({ match, handler });
}
globalThis.fetch = async (url, init = {}) => {
  const href = String(url);
  calls.push({ url: href, init });
  const hit = routes.find(r => (typeof r.match === "string" ? href.startsWith(r.match) : r.match.test(href)));
  if (!hit) throw new TypeError(`unexpected fetch ${href}`);
  return hit.handler(href, init);
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const sampleFrame = `data:image/png;base64,${pngBytes.toString("base64")}`;

function pcmSilenceBase64(samples = 1600) {
  const f32 = new Float32Array(samples);
  return Buffer.from(f32.buffer).toString("base64");
}

before(async () => {
  await import("../background.js");
  for (const fn of runtime.onInstalled.fns) await fn({ reason: "install" });
});

beforeEach(() => {
  routes = [];
  calls.length = 0;
  for (const key of Object.keys(store)) delete store[key];
  Object.assign(store, {
    activeProvider: "bitmind",
    videoActiveProvider: "bitmind",
    audioEngineMode: "auto",
    imageProfiles: [],
    audioProfiles: [],
    videoProfiles: [],
    recentDetections: [],
    videoDetectionHistory: [],
    audioSessions: [],
  });
});

test("AudioProviderEngine validates security rules and normalizes responses without fabricating scores", () => {
  const engine = globalThis.AudioProviderEngine;
  assert.ok(engine);

  assert.throws(
    () =>
      engine.validateCustomConfig({
        name: "Insecure Audio",
        endpoint: "http://remote.audio.test/predict",
        authType: "none",
      }),
    /Use an HTTPS endpoint/i
  );

  assert.throws(
    () =>
      engine.validateCustomConfig({
        name: "Token in URL",
        endpoint: "https://audio.example.test/detect?token=secret123",
        authType: "none",
      }),
    /URL parameters/i
  );

  assert.throws(
    () =>
      engine.validateCustomConfig({
        name: "Bad Transport",
        endpoint: "https://audio.example.test/detect",
        authType: "none",
        audioTransport: "url_json",
      }),
    /supported audio transport/i
  );

  const cfg = engine.validateCustomConfig({
    id: "aud-1",
    name: "Audio Guard",
    providerName: "AudioVendor",
    endpoint: "https://audio.example.test/detect",
    authType: "bearer",
    apiKey: "zt_test_123",
    audioTransport: "multipart",
    audioField: "audio_file",
    modelId: "aasist-v2",
  });

  const normalized = engine.normalizeCustomResponse(
    { label: "synthetic", confidence: 87, model: "aasist-v2" },
    cfg
  );
  assert.equal(normalized.isAI, true);
  assert.equal(normalized.confidence, 0.87);

  const report = engine.toAudioReport(normalized, 2.5, 42, cfg);
  assert.equal(report.engine, "custom_audio");
  assert.equal(report.overall_verdict, "SUSPICIOUS_AUDIO_DETECTED");
  assert.equal(report.cm_score, null);
  assert.equal(report.model_name, "aasist-v2");
});

test("Idempotent migration converts legacy image and video custom configs into profiles and redacts public output", () => {
  const existing = {
    customProviderConfig: {
      name: "Legacy Img API",
      endpoint: "https://legacy-img.test/scan",
      authType: "bearer",
      apiKey: "secret-img-token",
      imageTransport: "url_json",
      imageField: "image",
      isAIPath: "isAI",
    },
    videoCustomProviderConfig: {
      name: "Legacy Vid API",
      endpoint: "https://legacy-vid.test/scan",
      authType: "header",
      authHeaderName: "X-Key",
      apiKey: "secret-vid-token",
      videoTransport: "url_json",
      videoField: "video",
      isAIPath: "isAI",
    },
  };

  const migrated1 = migrateLegacyProfilesInStore(existing);
  assert.equal(migrated1.imageProfiles.length, 1);
  assert.equal(migrated1.imageProfiles[0].id, LEGACY_IMAGE_PROFILE_ID);
  assert.equal(migrated1.videoProfiles.length, 1);
  assert.equal(migrated1.videoProfiles[0].id, LEGACY_VIDEO_PROFILE_ID);

  // Idempotent on second run
  const migrated2 = migrateLegacyProfilesInStore(migrated1);
  assert.equal(migrated2.imageProfiles.length, 1);
  assert.equal(migrated2.videoProfiles.length, 1);

  // Public sanitization never exposes apiKey or raw secret headers
  const pub = sanitizePublicProfile(migrated1.imageProfiles[0], "image");
  assert.equal("apiKey" in pub, false);
  assert.equal("additionalHeaders" in pub, false);
  assert.equal(pub.selectionKey, selectionFromProfileId(LEGACY_IMAGE_PROFILE_ID));
  assert.equal(validateProfileForModality(migrated1.imageProfiles[0], "image").endpoint, "https://legacy-img.test/scan");
});

test("Multi-model CRUD, duplicate names, toggle/delete active fallback, and secret isolation across modalities", async () => {
  // Save two image profiles sharing display name and endpoint with different modelId
  const save1 = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    profile: {
      modality: "image",
      name: "MultiDetector",
      providerName: "Acme",
      endpoint: "https://api.acme.test/predict",
      authType: "bearer",
      apiKey: "acme-secret-1",
      modelId: "model-fast",
      imageTransport: "base64_json",
      imageField: "image",
    },
  });
  assert.equal(save1.ok, true);
  assert.equal("apiKey" in save1.profile, false);

  const save2 = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    setActive: true,
    profile: {
      modality: "image",
      name: "MultiDetector",
      providerName: "Acme",
      endpoint: "https://api.acme.test/predict",
      authType: "bearer",
      apiKey: "acme-secret-2",
      modelId: "model-accurate",
      imageTransport: "base64_json",
      imageField: "image",
    },
  });
  assert.equal(save2.ok, true);
  assert.notEqual(save1.profile.id, save2.profile.id);

  // Active provider should now be profile:<save2.id>, while video & audio remain defaults
  assert.equal(store.activeProvider, `profile:${save2.profile.id}`);
  assert.equal(store.videoActiveProvider, "bitmind");
  assert.equal(store.audioEngineMode, "auto");

  // GET_PUBLIC_STATUS and GET_SCANNER_SETTINGS must never expose secrets
  const pubStatus = await send({ type: "GET_PUBLIC_STATUS" });
  const scannerSettings = await send({ type: "GET_SCANNER_SETTINGS" });
  assert.equal(JSON.stringify(pubStatus).includes("acme-secret"), false);
  assert.equal(JSON.stringify(scannerSettings).includes("acme-secret"), false);
  assert.equal(pubStatus.imageProfiles.length, 2);

  // Batch readiness check succeeds for profile:<id>
  await checkImageProvider(msg => send(msg), `profile:${save2.profile.id}`);

  // Disabling the active profile resets activeProvider cleanly to bitmind
  const toggled = await send({
    type: "TOGGLE_EXTERNAL_PROFILE",
    modality: "image",
    id: save2.profile.id,
    enabled: false,
  });
  assert.equal(toggled.ok, true);
  assert.equal(store.activeProvider, "bitmind");

  // Re-enable, set active, then delete -> resets to bitmind
  await send({ type: "TOGGLE_EXTERNAL_PROFILE", modality: "image", id: save2.profile.id, enabled: true });
  await send({ type: "SET_ACTIVE_PROVIDER", provider: `profile:${save2.profile.id}` });
  assert.equal(store.activeProvider, `profile:${save2.profile.id}`);

  const del = await send({ type: "DELETE_EXTERNAL_PROFILE", modality: "image", id: save2.profile.id });
  assert.equal(del.ok, true);
  assert.equal(store.imageProfiles.length, 1);
  assert.equal(store.activeProvider, "bitmind");
});

test("Active image, audio (#205), and video (direct_video & extracted_frames) profile routing works end-to-end", async () => {
  // 1. Register & test image profile
  const imgSaved = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    setActive: true,
    profile: {
      modality: "image",
      name: "Img Profile",
      endpoint: "https://img.api.test/detect",
      authType: "bearer",
      apiKey: "img-tok",
      modelId: "img-v2",
      imageTransport: "base64_json",
      imageField: "image",
    },
  });
  assert.equal(imgSaved.ok, true);

  route("https://img.api.test/detect", () => json({ isAI: true, confidence: 0.91, model: "img-v2" }));
  const imgScan = await send({
    type: "ANALYZE_IMAGE",
    image: sampleFrame,
    provider: imgSaved.profile.selectionKey,
    source: "manual review",
  });
  assert.equal(imgScan.ok, true);
  assert.equal(imgScan.response.isAI, true);
  assert.equal(imgScan.response.model, "img-v2");

  // 2. Register, test, and route custom audio profile (#205)
  const audSaved = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    setActive: true,
    profile: {
      modality: "audio",
      name: "Voice Shield",
      providerName: "ShieldAudio",
      endpoint: "https://aud.api.test/verify",
      authType: "header",
      authHeaderName: "X-Audio-Key",
      apiKey: "aud-tok-secret",
      modelId: "shield-v1",
      audioTransport: "multipart",
      audioField: "audio",
    },
  });
  assert.equal(audSaved.ok, true);
  assert.equal(store.audioEngineMode, audSaved.profile.selectionKey);

  route("https://aud.api.test/verify", async (_href, init) => {
    assert.equal(init.headers.get("X-Audio-Key"), "aud-tok-secret");
    return json({ isAI: true, confidence: 0.96, explanation: "Cloned timbre" });
  });

  const testAud = await send({
    type: "TEST_EXTERNAL_PROFILE",
    modality: "audio",
    id: audSaved.profile.id,
  });
  assert.equal(testAud.ok, true);
  assert.equal(store.audioProfiles[0].verified, true);

  const deepRes = await send({
    type: "AUDIO_TRIGGER_DEEP_ANALYSIS",
    payload: {
      pcm_b64: pcmSilenceBase64(1600),
      sample_rate: 16000,
      duration_sec: 0.1,
      fileName: "voice-sample.wav",
    },
  });
  assert.equal(deepRes.ok, true);
  assert.equal(deepRes.report.engine, "custom_audio");
  assert.equal(deepRes.report.overall_verdict, "SUSPICIOUS_AUDIO_DETECTED");
  // Audio history must retain metadata without storing secret API keys
  assert.equal(JSON.stringify(store.audioDetectionHistory).includes("aud-tok-secret"), false);
  assert.equal(store.audioDetectionHistory[0].providerName, "ShieldAudio");

  // 3. Video profile: direct_video mode rejects frame-only payload without silent degradation
  const vidDirect = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    setActive: true,
    profile: {
      modality: "video",
      name: "Direct Vid",
      endpoint: "https://vid.api.test/direct",
      authType: "bearer",
      apiKey: "vid-tok",
      videoTransport: "multipart",
      videoField: "video",
      videoMode: "direct_video",
    },
  });
  assert.equal(vidDirect.ok, true);

  route("https://vid.api.test/direct", () => json({ isAI: false, confidence: 0.89 }));
  const directBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "video/mp4" });
  const directScan = await send({
    type: "SCAN_VIDEO",
    payload: {
      videoFile: directBlob,
      videoFileName: "clip.mp4",
      videoFileIsVideo: true,
      frames: [],
      scanType: "drag_drop",
      provider: vidDirect.profile.selectionKey,
    },
  });
  assert.equal(directScan.ok, true);
  assert.equal(directScan.data.evidenceSource, "whole_video");

  const directFramesOnlyReject = await send({
    type: "SCAN_VIDEO",
    payload: {
      frames: [{ dataUri: sampleFrame, timestamp: 1.0 }],
      videoFileIsVideo: false,
      scanType: "hover_scan",
      provider: vidDirect.profile.selectionKey,
    },
  });
  assert.equal(directFramesOnlyReject.ok, false);
  assert.match(directFramesOnlyReject.error, /direct-video mode/i);

  // 4. Video profile: extracted_frames mode sends frames sequentially with timestamps
  const vidFrames = await send({
    type: "SAVE_EXTERNAL_PROFILE",
    setActive: true,
    profile: {
      modality: "video",
      name: "Frame Vid",
      endpoint: "https://vid.api.test/frames",
      authType: "bearer",
      apiKey: "vid-frames-tok",
      videoTransport: "base64_json",
      videoField: "image",
      videoMode: "extracted_frames",
    },
  });
  let callNum = 0;
  route("https://vid.api.test/frames", () => {
    callNum++;
    return json({ isAI: callNum === 2, confidence: callNum === 2 ? 0.92 : 0.88 });
  });

  const framesScan = await send({
    type: "SCAN_VIDEO",
    payload: {
      videoFileIsVideo: true,
      explicitFrameExtraction: true,
      frames: [
        { dataUri: sampleFrame, timestamp: 0.5 },
        { dataUri: sampleFrame + " ", timestamp: 3.2 },
      ].map((f, idx) => ({
        timestamp: f.timestamp,
        dataUri: `data:image/png;base64,${Buffer.concat([pngBytes, Buffer.from(`f${idx}`)]).toString("base64")}`,
      })),
      scanType: "drag_drop",
      provider: vidFrames.profile.selectionKey,
    },
  });
  assert.equal(framesScan.ok, true);
  assert.equal(framesScan.data.evidenceSource, "captured_frames");
  assert.equal(framesScan.data.frameBreakdown.length, 2);
  assert.equal(framesScan.data.frameBreakdown[0].timestamp, 0.5);
  assert.equal(framesScan.data.frameBreakdown[1].timestamp, 3.2);

  // Successful scans and TEST_MOODYLENS_SERVER promote readiness from "unverified" to "verified"
  const afterScansStatus = await send({ type: "GET_PUBLIC_STATUS" });
  assert.equal(afterScansStatus.imageReadiness.state, "verified");
  assert.equal(afterScansStatus.videoReadiness.state, "verified");
  assert.equal(store.audioProfiles[0].verified, true);

  const savedMoody = await send({ type: "SAVE_MOODYLENS_SERVER_CONFIG", url: "https://moodylens.example.test" });
  assert.equal(savedMoody.ok, true);
  assert.equal(store.moodyLensVerificationState, "unverified");

  route("https://moodylens.example.test/api/v1/health", () => json({ status: "ok", models: [] }));
  route("https://moodylens.example.test/api/v1/ready", () => json({ status: "ready" }));
  route("https://moodylens.example.test/api/v1/models", () => json([]));
  const testedMoody = await send({ type: "TEST_MOODYLENS_SERVER" });
  assert.equal(testedMoody.ok, true);
  assert.equal(store.moodyLensVerificationState, "verified");
});
