import test from "node:test";
import assert from "node:assert/strict";

import {
  callExternalModel,
  configToProfile,
  profileToConfig,
  testExternalProfile,
  validateExternalProfile,
} from "../src/services/externalProvider.ts";
import {
  addOrUpdateProfileInList,
  DEFAULT_SELECTIONS,
  deleteProfileFromList,
  LEGACY_LOCAL_KEY,
  LEGACY_SESSION_KEY,
  markProfileVerifiedInList,
  MIGRATION_FLAG_KEY,
  migrateLegacyWebsiteConfigs,
  PROFILES_LOCAL_KEY,
  PROFILES_SESSION_KEY,
  toggleProfileInList,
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

function make1x1PngFile(name = "sample.png") {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  return new File([bytes], name, { type: "image/png" });
}

test("Multi-model CRUD allows duplicate display names and same endpoint with distinct modelId", () => {
  let profiles = [];

  const first = addOrUpdateProfileInList(profiles, {
    name: "Hive Detector",
    providerName: "Hive",
    modality: "image",
    endpoint: "https://api.example.com/v1/detect",
    authType: "bearer",
    apiKey: "key-a",
    modelId: "hive-image-v1",
  });
  profiles = first.profiles;

  const second = addOrUpdateProfileInList(profiles, {
    name: "Hive Detector",
    providerName: "Hive",
    modality: "image",
    endpoint: "https://api.example.com/v1/detect",
    authType: "bearer",
    apiKey: "key-a",
    modelId: "hive-image-v2",
  });
  profiles = second.profiles;

  assert.equal(profiles.length, 2);
  assert.notEqual(profiles[0].id, profiles[1].id);
  assert.equal(profiles[0].name, "Hive Detector");
  assert.equal(profiles[1].name, "Hive Detector");
  assert.equal(profiles[0].modelId, "hive-image-v1");
  assert.equal(profiles[1].modelId, "hive-image-v2");

  // Edit existing profile in place
  const edited = addOrUpdateProfileInList(profiles, {
    ...profiles[1],
    modelId: "hive-image-v2-turbo",
  });
  profiles = edited.profiles;
  assert.equal(profiles.length, 2);
  assert.equal(profiles[1].modelId, "hive-image-v2-turbo");

  // Delete & Toggle behavior resets active selection for that modality only
  const selections = { ...DEFAULT_SELECTIONS, image: `ext:${profiles[0].id}`, audio: "ext:aud-1" };
  const toggled = toggleProfileInList(profiles, selections, profiles[0].id, false);
  assert.equal(toggled.profiles[0].enabled, false);
  assert.equal(toggled.selections.image, "native");
  assert.equal(toggled.selections.audio, "ext:aud-1");

  const deleted = deleteProfileFromList(profiles, { ...DEFAULT_SELECTIONS, image: `ext:${profiles[1].id}` }, profiles[1].id);
  assert.equal(deleted.profiles.length, 1);
  assert.equal(deleted.selections.image, "native");

  // Display name / provider name fallback avoids generic label noise and verification persists cleanly
  const moodyOnly = addOrUpdateProfileInList([], {
    name: "moody",
    providerName: "",
    modality: "image",
    endpoint: "https://moody.example.test/api/v1/analyze/image",
    authType: "none",
  });
  assert.equal(moodyOnly.saved.name, "moody");
  assert.equal(moodyOnly.saved.providerName, "moody");
  assert.equal(moodyOnly.saved.verified, false);

  const verifiedList = markProfileVerifiedInList(moodyOnly.profiles, moodyOnly.saved.id);
  assert.equal(verifiedList[0].verified, true);
});

test("Security validation rejects insecure remote HTTP, embedded URL secrets, reserved headers, and field collisions", () => {
  assert.throws(
    () =>
      validateExternalProfile({
        name: "Insecure",
        modality: "audio",
        endpoint: "http://remote.example.com/detect",
        authType: "none",
      }),
    /Use an HTTPS endpoint/i
  );

  // Localhost HTTP allowed
  const localProfile = validateExternalProfile({
    name: "Localhost Dev",
    modality: "video",
    endpoint: "http://127.0.0.1:9000/predict",
    authType: "none",
  });
  assert.equal(localProfile.endpoint, "http://127.0.0.1:9000/predict");

  // Sensitive query parameter keys rejected
  for (const param of ["api_key=abc", "token=xyz", "secret=123", "auth=1", "key=abc"]) {
    assert.throws(
      () =>
        validateExternalProfile({
          name: "Leaky Query",
          modality: "image",
          endpoint: `https://api.example.com/detect?${param}`,
          authType: "none",
        }),
      /URL parameters/i
    );
  }

  // Embedded credentials rejected
  assert.throws(
    () =>
      validateExternalProfile({
        name: "Embedded Auth",
        modality: "image",
        endpoint: "https://user:pass@api.example.com/detect",
        authType: "none",
      }),
    /username\/password/i
  );

  // Reserved header overwrite rejected
  assert.throws(
    () =>
      validateExternalProfile({
        name: "Bad Header",
        modality: "image",
        endpoint: "https://api.example.com/detect",
        authType: "none",
        additionalHeaders: { Authorization: "Bearer spoof" },
      }),
    /header 'Authorization'/i
  );

  // Colliding mediaField & modelField rejected
  assert.throws(
    () =>
      validateExternalProfile({
        name: "Collision",
        modality: "image",
        endpoint: "https://api.example.com/detect",
        authType: "none",
        modelId: "m1",
        requestConfig: { transport: "multipart", mediaField: "payload", modelField: "payload" },
      }),
    /cannot share the same name/i
  );
});

test("Legacy single-provider migration into multi-model registry is idempotent and preserves credentials", () => {
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();

  local.setItem(
    LEGACY_LOCAL_KEY,
    JSON.stringify({
      name: "My Old Endpoint",
      endpoint: "https://legacy.example.com/detect",
      authType: "bearer",
      apiKey: "legacy-secret-key",
      imageTransport: "multipart",
      imageField: "media",
      modelId: "legacy-v1",
      rememberKey: true,
    })
  );

  const firstRun = migrateLegacyWebsiteConfigs({ local, session });
  assert.equal(firstRun.profiles.length, 1);
  assert.equal(firstRun.profiles[0].id, "migrated-legacy-image-local");
  assert.equal(firstRun.profiles[0].modality, "image");
  assert.equal(firstRun.profiles[0].apiKey, "legacy-secret-key");
  assert.equal(firstRun.profiles[0].requestConfig.mediaField, "media");
  assert.equal(local.getItem(MIGRATION_FLAG_KEY), "1");

  // Running migration again must not duplicate or wipe credentials
  const secondRun = migrateLegacyWebsiteConfigs({ local, session });
  assert.equal(secondRun.profiles.length, 1);
  assert.equal(secondRun.profiles[0].apiKey, "legacy-secret-key");
  assert.equal(JSON.parse(local.getItem(PROFILES_LOCAL_KEY)).length, 1);
  assert.equal(JSON.parse(session.getItem(PROFILES_SESSION_KEY)).length, 0);

  // Round-trip configToProfile <-> profileToConfig preserves fields
  const flat = profileToConfig(secondRun.profiles[0]);
  const rebuilt = configToProfile(flat, secondRun.profiles[0].id, "image");
  assert.equal(rebuilt.endpoint, "https://legacy.example.com/detect");
  assert.equal(rebuilt.modelId, "legacy-v1");
});

test("callExternalModel dispatches image, audio, direct video, and explicit extracted frames accurately", async () => {
  const origFetch = globalThis.fetch;
  const requests = [];

  try {
    // 1. Image model
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return new Response(
        JSON.stringify({ isAI: true, confidence: 0.92, model: "img-net-v3", explanation: "GAN artifacts" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    const imgRes = await callExternalModel(make1x1PngFile("portrait.png"), {
      id: "img-1",
      name: "Image Net",
      providerName: "DeepScan",
      modality: "image",
      endpoint: "https://api.deepscan.test/v1/image",
      authType: "header",
      authHeaderName: "X-API-Key",
      apiKey: "secret-img",
      modelId: "img-net-v3",
      requestConfig: { transport: "multipart", mediaField: "file", modelField: "model" },
    });
    assert.equal(imgRes.modality, "image");
    assert.equal(imgRes.isAI, true);
    assert.equal(imgRes.verdict, "likely_ai");
    assert.equal(imgRes.confidence, 0.92);
    assert.equal(imgRes.providerName, "DeepScan");
    assert.equal(requests[0].init.headers.get("X-API-Key"), "secret-img");

    // 2. Audio model
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return new Response(
        JSON.stringify({ label: "human", confidence: 88, explanation: "Natural voice" }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    const wavFile = new File([new Uint8Array(64)], "clip.wav", { type: "audio/wav" });
    const audRes = await callExternalModel(wavFile, {
      id: "aud-1",
      name: "VoiceGuard",
      providerName: "AudioCo",
      modality: "audio",
      endpoint: "https://audio.example.test/check",
      authType: "bearer",
      apiKey: "aud-tok",
      modelId: "vg-2",
      requestConfig: { transport: "binary", mediaField: "audio", modelHeaderName: "X-Model" },
    });
    assert.equal(audRes.modality, "audio");
    assert.equal(audRes.isAI, false);
    assert.equal(audRes.verdict, "likely_not_ai");
    assert.equal(audRes.confidence, 0.88);
    assert.equal(requests[1].init.headers.get("X-Model"), "vg-2");

    // 3. Direct whole-video upload (never calls frame extractor)
    let extractorCalled = false;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ isAI: false, confidence: 0.95 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const vidFile = new File([new Uint8Array(128)], "clip.mp4", { type: "video/mp4" });
    const directVidRes = await callExternalModel(
      vidFile,
      {
        id: "vid-direct",
        name: "Whole Video Detector",
        modality: "video",
        endpoint: "https://video.example.test/whole",
        authType: "none",
        requestConfig: { transport: "multipart", mediaField: "video", videoMode: "direct_video" },
      },
      {
        extractFrames: async () => {
          extractorCalled = true;
          return [];
        },
      }
    );
    assert.equal(extractorCalled, false);
    assert.equal(directVidRes.videoAnalysisMode, "direct_video");
    assert.equal(directVidRes.isAI, false);

    // 4. Extracted-frames video mode preserves exact timestamps and scores
    const frameResponses = [
      { isAI: false, confidence: 0.91, explanation: "Clean frame" },
      { isAI: true, confidence: 0.84, explanation: "Face warp" },
    ];
    let frameCallIdx = 0;
    globalThis.fetch = async () =>
      new Response(JSON.stringify(frameResponses[frameCallIdx++]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const frameVidRes = await callExternalModel(
      vidFile,
      {
        id: "vid-frames",
        name: "Keyframe Inspector",
        modality: "video",
        endpoint: "https://frames.example.test/score",
        authType: "none",
        modelId: "kf-1",
        requestConfig: { transport: "multipart", mediaField: "image", videoMode: "extracted_frames" },
      },
      {
        extractFrames: async () => [
          { timestamp: 1.5, file: make1x1PngFile("f1.png") },
          { timestamp: 4.2, file: make1x1PngFile("f2.png") },
        ],
      }
    );
    assert.equal(frameVidRes.videoAnalysisMode, "extracted_frames");
    assert.equal(frameVidRes.isAI, true);
    assert.equal(frameVidRes.frameBreakdown?.length, 2);
    assert.equal(frameVidRes.frameBreakdown[0].timestamp, 1.5);
    assert.equal(frameVidRes.frameBreakdown[1].timestamp, 4.2);
    assert.equal(frameVidRes.frameBreakdown[1].isAI, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Error handling surfaces explicit actionable messages for 401, 429, 500, invalid JSON, CORS, timeout, and url_json upload", async () => {
  const origFetch = globalThis.fetch;
  const baseProfile = {
    id: "err-prof",
    name: "Error Test Model",
    modality: "image",
    endpoint: "https://err.example.test/detect",
    authType: "bearer",
    apiKey: "k",
  };

  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ message: "Bad key" }), { status: 401 });
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /Authentication failed \(401\)/i);

    globalThis.fetch = async () => new Response(JSON.stringify({ error: "Slow down" }), { status: 429 });
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /Rate limit exceeded \(429\)/i);

    globalThis.fetch = async () => new Response("upstream down", { status: 500 });
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /External provider error \(500\)/i);

    globalThis.fetch = async () => new Response("<html>not json</html>", { status: 200 });
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /not valid JSON/i);

    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /CORS/i);

    globalThis.fetch = async () => {
      throw new DOMException("Timed out", "TimeoutError");
    };
    await assert.rejects(() => callExternalModel(make1x1PngFile(), baseProfile), /timed out/i);

    await assert.rejects(
      () =>
        callExternalModel(make1x1PngFile(), {
          ...baseProfile,
          requestConfig: { transport: "url_json", mediaField: "url" },
        }),
      /JSON URL transport requires/i
    );

    // Connectivity probe works for audio profile without crashing
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ isAI: false, confidence: 0.99 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const probe = await testExternalProfile({
      id: "aud-probe",
      name: "Audio Probe",
      modality: "audio",
      endpoint: "https://err.example.test/audio",
      authType: "none",
    });
    assert.equal(probe.ok, true);
    assert.equal(probe.result.verdict, "likely_not_ai");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("Issue #90: External results persist in history with exact verdict, confidence, model metadata, and zero secrets", () => {
  const result = {
    id: "res-90",
    modality: "video",
    profileId: "vid-p1",
    providerName: "Reality Defender",
    endpoint: "https://api.reality.test/v2/scan",
    model: "rd-vid-v2",
    isAI: true,
    verdict: "likely_ai",
    confidence: 0.9432,
    aiProbability: 0.9432,
    similarity: null,
    explanation: "Temporal blending anomalies detected.",
    processingMs: 412,
    analyzedAt: "2026-12-01T12:00:00.000Z",
    fileName: "interview.mp4",
    videoAnalysisMode: "extracted_frames",
    frameBreakdown: [
      { timestamp: 1.0, isAI: false, confidence: 0.85, verdict: "likely_not_ai" },
      { timestamp: 5.5, isAI: true, confidence: 0.9432, verdict: "likely_ai" },
    ],
    rawResponse: { secretHeaderEcho: "should-be-stripped", raw: [1, 2, 3] },
  };

  const entry = createExternalHistoryEntry(result, "interview.mp4");
  const serialized = JSON.stringify([entry]);
  const parsed = JSON.parse(serialized);
  const restored = normalizeHistoryEntry(parsed[0]);

  assert.ok(restored);
  assert.equal(restored.kind, "external");
  assert.equal(restored.fileName, "interview.mp4");
  assert.equal(restored.at, "2026-12-01T12:00:00.000Z");
  assert.equal(restored.externalResult.providerName, "Reality Defender");
  assert.equal(restored.externalResult.model, "rd-vid-v2");
  assert.equal(restored.externalResult.modality, "video");
  assert.equal(restored.externalResult.confidence, 0.9432);
  assert.equal(restored.externalResult.verdict, "likely_ai");
  assert.equal(restored.externalResult.frameBreakdown?.length, 2);
  assert.equal("rawResponse" in restored.externalResult, false);
});
