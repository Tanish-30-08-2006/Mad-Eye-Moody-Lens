import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { Element, makeDocument } from "./video-ui-fixture.mjs";

const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

test("sidepanel.html has no duplicate DOM IDs (including spAudioProviderSelect and spAudioModelBadge)", async () => {
  const html = await readFile(new URL("../../frontend/sidepanel.html", import.meta.url), "utf8");
  const ids = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map(m => m[1]);
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  const duplicates = [...counts.entries()].filter(([, n]) => n > 1);
  assert.deepEqual(duplicates, [], `Duplicate DOM IDs found: ${JSON.stringify(duplicates)}`);
  assert.equal(counts.get("spAudioProviderSelect"), 1);
  assert.equal(counts.get("spAudioModelBadge"), 1);
});

test("audio-manager.js auto fallback throws guidance error instead of ReferenceError when all providers are unconfigured", async () => {
  const raw = await readFile(new URL("../audio/audio-manager.js", import.meta.url), "utf8");
  const src = raw
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace(/\bexport\s+(?=(?:async\s+)?function\b|const\b|let\b)/g, "");
  const context = vm.createContext({
    console: { info() {}, warn() {}, error() {}, log() {} },
    WebSocket: { OPEN: 1 },
    URL,
    Blob,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    Float32Array,
    Int16Array,
    DataView,
    ArrayBuffer,
    atob: s => Buffer.from(s, "base64").toString("binary"),
    btoa: s => Buffer.from(s, "binary").toString("base64"),
    setTimeout,
    clearTimeout,
    AudioSession: { getActive: () => null },
    AudioRiskEngine: {},
    AudioStorage: {},
    pcmToWavBlob: () => new Blob([]),
    base64ToFloat32Array: () => new Float32Array(512),
    callZeroTrueAudioApi: async () => ({}),
    isProfileSelection: () => false,
    resolveCustomProfile: () => null,
    chrome: {
      storage: {
        local: {
          get: async () => ({ audioEngineMode: "auto", zeroTrueApiKey: "", audioProfiles: [] }),
          set: async () => {},
        },
      },
      runtime: { sendMessage: async () => ({}) },
    },
    MoodyLens: {
      getServerConfig: async () => ({ baseUrl: "", apiKey: "" }),
      serverIsUsable: async () => false,
    },
  });
  vm.runInContext(src, context);
  await assert.rejects(
    () => context.triggerDeepAnalysis({ pcm_b64: "AAAA", sample_rate: 16000, duration_sec: 1 }),
    err => {
      assert.ok(!(err instanceof ReferenceError), `Unexpected ReferenceError: ${err.message}`);
      assert.match(err.message, /Local inference model is offline and no ZeroTrue API key was found/);
      return true;
    }
  );
});

test("sidepanel.js readFile clears stale image state on rejection and setImage clears imageErrorBanner", async () => {
  const src = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
  const setImageBlock = src.slice(src.indexOf("function clearSelectedImageState()"), src.indexOf("const SUPPORTED_IMAGE_MIME_BY_EXTENSION"));
  const readFileBlock = src.slice(src.indexOf("function readFile(file)"), src.indexOf("function getDroppedFile(dataTransfer)"));
  const gradcamBlock = src.slice(src.indexOf("let lastImageResult = null;"), src.indexOf('$("gradcamToggle")?.addEventListener'));

  const doc = makeDocument();
  const $ = id => doc.getElementById(id);
  const helperContext = vm.createContext({
    $,
    document: doc,
    console: { warn() {} },
    getImageMimeType: f => (f.type && f.type.startsWith("image/") ? f.type : ""),
    switchTab: () => {},
    showErrorBanner: (id, pfx, msg) => { $(id).textContent = `${pfx}${msg}`; $(id).style.display = "block"; },
    clearErrorBanner: id => { $(id).textContent = ""; $(id).style.display = "none"; },
    send: async () => ({ ok: false }),
    Image: class MockImage { set src(v) { queueMicrotask(() => this.onload?.()); } },
    FileReader: class MockReader {
      readAsDataURL() { queueMicrotask(() => { this.result = "data:image/png;base64,YQ=="; this.onloadend?.(); }); }
    },
  });
  vm.runInContext('let selectedImage = "";\n' + setImageBlock + "\n" + readFileBlock + "\n" + gradcamBlock, helperContext);

  helperContext.setImage("data:image/png;base64,YQ==", "Ready");
  vm.runInContext('lastImageResult = { normalizedResult: { analysisId: "img-1" } }; lastImageExplanation = { items: [{}] };', helperContext);
  $("gradcamSection").style.display = "block";
  $("downloadImageReport").disabled = false;

  // Reject unsupported file
  helperContext.readFile({ name: "note.txt", type: "text/plain", size: 128 });
  assert.equal(vm.runInContext("selectedImage", helperContext), "");
  assert.equal(vm.runInContext("lastImageResult", helperContext), null);
  assert.equal(vm.runInContext("lastImageExplanation", helperContext), null);
  assert.equal($("preview").getAttribute("src"), null);
  assert.equal($("gradcamSection").style.display, "none");
  assert.equal($("downloadImageReport").disabled, true);
  assert.match($("imageErrorBanner").textContent, /Unsupported File/);

  // Calling setImage clears the error banner
  helperContext.setImage("https://example.com/photo.jpg", "Ready");
  assert.equal($("imageErrorBanner").style.display, "none");
  assert.equal($("imageErrorBanner").textContent, "");

  // Reject > 8 MB file
  helperContext.readFile({ name: "huge.png", type: "image/png", size: 9 * 1024 * 1024 });
  assert.equal(vm.runInContext("selectedImage", helperContext), "");
  assert.match($("imageErrorBanner").textContent, /File Too Large/);
});

test("sidepanel.js loadAndRenderGradcam ignores stale response after newer scan or cleared state", async () => {
  const src = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
  const gradcamBlock = src.slice(src.indexOf("let lastImageResult = null;"), src.indexOf('$("gradcamToggle")?.addEventListener'));
  const doc = makeDocument();
  const $ = id => doc.getElementById(id);
  const pending = deferred();
  const ctx = vm.createContext({
    $,
    document: doc,
    console: { warn() {} },
    selectedImage: "data:image/png;base64,YQ==",
    send: async () => pending.promise,
    Image: class MockImage {
      constructor() { this.width = 100; this.height = 100; this.naturalWidth = 100; this.naturalHeight = 100; }
      set src(v) { queueMicrotask(() => this.onload?.()); }
    },
  });
  vm.runInContext(gradcamBlock, ctx);
  vm.runInContext('lastImageResult = { normalizedResult: { analysisId: "scan-1" } };', ctx);

  const task = ctx.loadAndRenderGradcam("scan-1");
  // Simulate a newer scan replacing lastImageResult while scan-1 Grad-CAM is in flight
  vm.runInContext('lastImageResult = { normalizedResult: { analysisId: "scan-2" } };', ctx);
  pending.resolve({ ok: true, explanation: { items: [{ box: [1, 1, 10, 10] }] } });
  await task;

  assert.equal(vm.runInContext("lastImageExplanation", ctx), null);
  assert.equal(vm.runInContext("lastImageResult.gradcam", ctx), undefined);
});

test("sidepanel.js clearAudioReport resets lastAudioPcm so playback report does not reuse uploaded file visuals", async () => {
  const src = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
  const audioBlock = src.slice(src.indexOf("function clearAudioReport()"), src.indexOf('$("downloadAudioReport")?.addEventListener'));
  const doc = makeDocument();
  const $ = id => doc.getElementById(id);
  const ctx = vm.createContext({
    $,
    document: doc,
    console: { warn() {} },
    switchTab: () => {},
    showPlaybackCaptureUI: () => {},
  });
  // Replace dynamic import in renderCompleteAudioReport with a sentinel that would fail if called with null PCM
  const patched = audioBlock.replace('import("./audio/audio-visuals.mjs")', 'Promise.reject(new Error("should not import when lastAudioPcm is null"))');
  vm.runInContext(patched, ctx);

  vm.runInContext("lastAudioPcm = new Float32Array(1024);", ctx);
  ctx.clearAudioReport();
  assert.equal(vm.runInContext("lastAudioPcm", ctx), null);
  assert.equal($("downloadAudioReport").disabled, true);

  ctx.renderCompleteAudioReport({ overall_verdict: "human", verdict_label: "Human", timeline: [] });
  await tick();
  assert.equal(vm.runInContext("lastAudioVisualData", ctx), null);
  assert.equal($("audioVisualSection").style.display, "none");
  assert.equal($("downloadAudioReport").disabled, false);
});

test("background.js TEST_MOODYLENS_SERVER handles override url/apiKey without mutating stored state and reports ready: false", async () => {
  const src = await readFile(new URL("../background.js", import.meta.url), "utf8");
  const start = src.indexOf('  if (message.type === "TEST_MOODYLENS_SERVER") {');
  const end = src.indexOf('  if (message.type === "GET_MOODYLENS_EXPLANATION") {');
  assert.ok(start >= 0 && end > start);
  const handlerSlice = src.slice(start, end);

  let storageSetCalls = 0;
  let checkedCfg = null;
  const fn = new Function(
    "message",
    "sender",
    "sendResponse",
    "deps",
    `const { isExtensionPage, chrome, MOODYLENS_DEFAULTS, MoodyLens, moodyLensConfig, providerSetupMessage, serializedStorageUpdate, markRuntimeVerification, broadcastScannerSettings } = deps;\n${handlerSlice}`
  );

  const response = await new Promise(resolve => {
    fn(
      { type: "TEST_MOODYLENS_SERVER", url: "https://override.example.com/", apiKey: "  temp-key  " },
      { id: "ext-id" },
      resolve,
      {
        isExtensionPage: () => true,
        MOODYLENS_DEFAULTS: { moodyLensServerUrl: "https://saved.example.com", moodyLensApiKey: "saved-key", moodyLensUpdatedAt: 1 },
        moodyLensConfig: s => ({ baseUrl: s.moodyLensServerUrl, apiKey: s.moodyLensApiKey, updatedAt: s.moodyLensUpdatedAt }),
        providerSetupMessage: () => "Not configured",
        serializedStorageUpdate: fn => fn(),
        markRuntimeVerification: async () => {},
        broadcastScannerSettings: async () => {},
        chrome: {
          storage: {
            local: {
              get: async () => ({ moodyLensServerUrl: "https://saved.example.com", moodyLensApiKey: "saved-key", moodyLensUpdatedAt: 1 }),
              set: async () => { storageSetCalls++; },
            },
          },
        },
        MoodyLens: {
          PROVIDER_ID: "moodylens",
          validateServerUrl: u => u.replace(/\/+$/, ""),
          serverIsUsable: async () => true,
          checkServer: async cfg => {
            checkedCfg = cfg;
            return { ready: false, error: "Backend unhealthy" };
          },
        },
      }
    );
  });

  assert.equal(checkedCfg.baseUrl, "https://override.example.com");
  assert.equal(checkedCfg.apiKey, "temp-key");
  assert.equal(storageSetCalls, 0, "Override URL test should not overwrite saved verification state");
  assert.equal(response.ok, false);
  assert.equal(response.ready, false);
  assert.equal(response.state, "invalid");
  assert.equal(response.error, "Backend unhealthy");
});

test("tab playback AUDIO_DEEP_ANALYSIS_COMPLETE includes pcm_b64 for visuals and sidepanel decodeBase64Float32 restores samples", async () => {
  const amRaw = await readFile(new URL("../audio/audio-manager.js", import.meta.url), "utf8");
  const amSrc = amRaw
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace(/\bexport\s+(?=(?:async\s+)?function\b|const\b|let\b)/g, "");
  const sentMessages = [];
  const storedItems = [];
  const amCtx = vm.createContext({
    console: { info() {}, warn() {}, error() {}, log() {} },
    WebSocket: { OPEN: 1 },
    URL, Blob, TextDecoder, TextEncoder, Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
    atob: s => Buffer.from(s, "base64").toString("binary"),
    btoa: s => Buffer.from(s, "binary").toString("base64"),
    setTimeout, clearTimeout,
    AudioSession: { getActive: () => null },
    AudioRiskEngine: {},
    AudioStorage: { addDetection: async () => {}, updateSession: async () => {} },
    pcmToWavBlob: () => new Blob([]),
    base64ToFloat32Array: () => new Float32Array(512),
    callZeroTrueAudioApi: async () => ({}),
    isProfileSelection: () => false,
    resolveCustomProfile: () => null,
    MoodyLens: { getServerConfig: async () => ({}), serverIsUsable: async () => false },
    chrome: {
      storage: { local: { get: async () => ({}), set: async obj => storedItems.push(obj) } },
      runtime: { sendMessage: async msg => { sentMessages.push(msg); return {}; } },
    },
  });
  vm.runInContext(amSrc, amCtx);

  const sampleInput = new Float32Array([0.25, -0.5, 0.75, -0.125]);
  const pcmB64 = Buffer.from(sampleInput.buffer).toString("base64");
  await amCtx.handleDeepAnalysisResult({ overall_verdict: "human", incidents_count: 0 }, { audioSource: "Tab capture" }, { pcm_b64: pcmB64, sample_rate: 16000 });

  const completeMsg = sentMessages.find(m => m.type === "AUDIO_DEEP_ANALYSIS_COMPLETE");
  assert.ok(completeMsg);
  assert.equal(completeMsg.pcm_b64, pcmB64);
  assert.equal(completeMsg.sample_rate, 16000);
  assert.equal(storedItems.some(o => o.lastAudioForensicReport?.pcm_b64 !== undefined), false);

  const spSrc = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
  const audioBlock = spSrc.slice(spSrc.indexOf("function clearAudioReport()"), spSrc.indexOf('$("downloadAudioReport")?.addEventListener'));
  const doc = makeDocument();
  const spCtx = vm.createContext({
    $: id => doc.getElementById(id),
    document: doc,
    console: { warn() {} },
    atob: s => Buffer.from(s, "base64").toString("binary"),
    Uint8Array, Float32Array,
    switchTab: () => {},
    showPlaybackCaptureUI: () => {},
  });
  vm.runInContext(audioBlock, spCtx);
  const decoded = spCtx.decodeBase64Float32(pcmB64);
  assert.equal(decoded.length, 4);
  assert.deepEqual(Array.from(decoded), Array.from(sampleInput));
});

test("local WebSocket deep_analysis_result preserves playbackAudio PCM and auto mode connects to local WS", async () => {
  const amRaw = await readFile(new URL("../audio/audio-manager.js", import.meta.url), "utf8");
  const amSrc = amRaw
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace(/\bexport\s+(?=(?:async\s+)?function\b|const\b|let\b)/g, "");
  const sentMessages = [];
  const wsPayloads = [];
  let wsUrls = [];
  let engineMode = "moodylens";

  class MockWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    static CLOSED = 3;
    static CLOSING = 2;
    constructor(url) {
      wsUrls.push(url);
      this.readyState = 1;
    }
    send(data) {
      wsPayloads.push(JSON.parse(data));
    }
  }

  const amCtx = vm.createContext({
    console: { info() {}, warn() {}, error() {}, log() {} },
    WebSocket: MockWebSocket,
    URL, Blob, TextDecoder, TextEncoder, Uint8Array, Float32Array, Int16Array, DataView, ArrayBuffer,
    atob: s => Buffer.from(s, "base64").toString("binary"),
    btoa: s => Buffer.from(s, "binary").toString("base64"),
    setTimeout, clearTimeout,
    AudioSession: { getActive: () => null },
    AudioRiskEngine: {},
    AudioStorage: { addDetection: async () => {}, updateSession: async () => {} },
    pcmToWavBlob: () => new Blob([]),
    base64ToFloat32Array: () => new Float32Array(512),
    callZeroTrueAudioApi: async () => ({}),
    isProfileSelection: () => false,
    resolveCustomProfile: () => null,
    MoodyLens: { getServerConfig: async () => ({}), serverIsUsable: async () => false },
    chrome: {
      storage: { local: { get: async () => ({ audioEngineMode: engineMode, zeroTrueApiKey: "", audioProfiles: [] }), set: async () => {} } },
      runtime: { sendMessage: async msg => { sentMessages.push(msg); return {}; } },
    },
  });
  vm.runInContext(amSrc, amCtx);

  // In moodylens mode, connectWebSocket does not open local WS
  await amCtx.connectWebSocket();
  assert.equal(wsUrls.length, 0);

  // In auto mode, connectWebSocket connects to local WS
  engineMode = "auto";
  await amCtx.connectWebSocket();
  assert.deepEqual(wsUrls, ["ws://127.0.0.1:8765"]);

  // Authenticate mock WS and trigger tab capture deep analysis via local WS path
  vm.runInContext('_wsAuthOk = true;', amCtx);
  const sampleInput = new Float32Array([0.1, -0.2, 0.3, -0.4]);
  const pcmB64 = Buffer.from(sampleInput.buffer).toString("base64");
  const pending = amCtx.triggerDeepAnalysis({ pcm_b64: pcmB64, sample_rate: 16000, duration_sec: 1, audioSource: "Tab capture", provider: "local" });
  await tick();

  const req = wsPayloads.find(p => p.type === "deep_analysis");
  assert.ok(req && req.requestId);
  amCtx.handleServerMessage({ type: "deep_analysis_result", requestId: req.requestId, overall_verdict: "human", incidents_count: 0 });
  await pending;

  const completeMsg = sentMessages.find(m => m.type === "AUDIO_DEEP_ANALYSIS_COMPLETE");
  assert.ok(completeMsg);
  assert.equal(completeMsg.pcm_b64, pcmB64);
  assert.equal(completeMsg.sample_rate, 16000);
});
