import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { encodeAudioPcm, selectedAudioProfileChanged } from "../../frontend/audio/audio-file.mjs";
import { audioReportForExport, audioReportView, formatAudioScore, SAMPLE_RATE } from "../../frontend/audio/audio-report.mjs";
import { EXT_URL, installChromeMock } from "./chrome-mock.mjs";
import { Element, makeDocument, walk } from "./video-ui-fixture.mjs";

const source = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
const pane = source.slice(source.indexOf("function clearAudioReport()"), source.indexOf("const RECENT_HISTORY_LIMIT"))
  .replaceAll('import("./audio/audio-report.mjs")', "Promise.resolve(reportModule)")
  .replaceAll('import("./audio/audio-file.mjs")', "Promise.resolve(fileModule)")
  .replace('import("./audio/audio-workbench.mjs")', "Promise.resolve(workbenchModule)");
const tick = () => new Promise(resolve => setImmediate(resolve));
const likelyReal = { overall_verdict: "CLEAN_SPEECH", ai_probability: 0.18, model_name: "<img src=x onerror=alert(1)>" };
const likelyFake = { overall_verdict: "SUSPICIOUS_AUDIO_DETECTED", ai_probability: 0.92 };

function panelFixture() {
  const document = makeDocument();
  const $ = id => document.getElementById(id);
  const window = new Element("window", document);
  const uploads = [], mounted = [];
  let listen, onStorage;
  const context = vm.createContext({
    $, document, window, AbortController, crypto, switchTab() {},
    reportModule: { audioReportForExport, audioReportView, formatAudioScore, SAMPLE_RATE },
    fileModule: { encodeAudioPcm, selectedAudioProfileChanged, async decodeAudioFile(file) {
      if (file.bad) throw new Error("Invalid fixture audio");
      return file.pcm;
    } },
    workbenchModule: { mountAudioWorkbench(_root, report, upload) { mounted.push({ report, upload }); } },
    chrome: {
      runtime: { onMessage: { addListener(fn) { listen = fn; } } },
      storage: { onChanged: { addListener(fn) { onStorage = fn; } } },
    },
    send(payload) {
      return new Promise(resolve => uploads.push({ payload, resolve }));
    },
  });
  vm.runInContext(pane, context);
  return { $, window, uploads, mounted, listen,
    settings(changes = { audioEngineMode: {} }) { onStorage(changes, "local"); },
    analyze(pcm, bad = false) {
      context.file = { name: "same-duration.wav", pcm, bad };
      return vm.runInContext("processSharedAudioFile(file)", context);
    },
    clear() { vm.runInContext("clearAudioReport()", context); },
    current() { return vm.runInContext("currentAudioUpload", context); },
  };
}

test("the side panel accepts only the current direct result for equal-duration files", async () => {
  const panel = panelFixture();
  const pcmA = new Float32Array(64000).fill(0.1), pcmB = new Float32Array(64000).fill(0.6);
  const a = panel.analyze(pcmA);
  await tick();
  const obsolete = panel.current();
  const b = panel.analyze(pcmB);
  await tick();
  const [sentA, sentB] = panel.uploads;
  const idA = sentA.payload.payload.clientAnalysisId, idB = sentB.payload.payload.clientAnalysisId;
  assert.notEqual(idA, idB);
  assert.equal(obsolete.controller.signal.aborted, true);
  assert.equal(obsolete.pcm, null);

  panel.listen({ type: "AUDIO_DEEP_ANALYSIS_COMPLETE", clientAnalysisId: idB, report: likelyFake });
  panel.listen({ type: "AUDIO_DEEP_ANALYSIS_COMPLETE", report: likelyFake });
  sentB.resolve({ ok: true, clientAnalysisId: idB, report: likelyReal });
  await b;
  sentA.resolve({ ok: true, clientAnalysisId: idA, report: likelyFake });
  await a;
  panel.listen({ type: "AUDIO_DEEP_ANALYSIS_COMPLETE", clientAnalysisId: idB, report: likelyFake });
  await tick();
  assert.equal(panel.mounted.length, 1);
  assert.equal(panel.mounted[0].upload.pcm, pcmB);
  assert.equal(panel.$("reportVerdictTitle").textContent, "Likely real");
  assert.equal(panel.$("reportModelInfo").textContent, likelyReal.model_name);
  assert.equal(walk(panel.$("reportModelInfo")).some(element => element.tagName === "img"), false);

  const latest = panel.current();
  panel.clear();
  panel.listen({ type: "AUDIO_DEEP_ANALYSIS_COMPLETE", clientAnalysisId: idB, report: likelyFake });
  assert.equal(latest.pcm, null);
  assert.equal(panel.$("audioAcousticEvidence").hidden, true);
  assert.equal(panel.$("audioReportCard").style.display, "none");
});

test("file decode errors, mismatched identity and provider switches invalidate pending work", async () => {
  const panel = panelFixture();
  const pcm = new Float32Array(4);
  await panel.analyze(pcm, true);
  assert.match(panel.$("audioForensicStatusBanner").textContent, /Invalid fixture audio/);
  assert.equal(panel.uploads.length, 0);

  const mismatched = panel.analyze(pcm);
  await tick();
  panel.uploads[0].resolve({ ok: true, clientAnalysisId: "different", report: likelyFake });
  await mismatched;
  assert.match(panel.$("audioForensicStatusBanner").textContent, /could not be matched/);

  const pending = panel.analyze(pcm);
  await tick();
  panel.settings();
  const request = panel.uploads[1];
  request.resolve({ ok: true, clientAnalysisId: request.payload.payload.clientAnalysisId, report: likelyFake });
  await pending;
  assert.match(panel.$("audioForensicStatusBanner").textContent, /provider settings changed/);
  assert.equal(panel.mounted.length, 0);
});

test("profile selection reaches the upload and verification alone keeps the report current", async () => {
  const panel = panelFixture();
  const profile = { id: "provider-a", enabled: true, updatedAt: 20, verified: false };
  const checked = { ...profile, verified: true, verifiedAt: 30 };
  const report = { ...likelyFake, engine: "custom_audio", providerName: "Fixture Audio API", timeline: [
    { start_sec: 0, end_sec: 4, is_speech: true, category: "POSSIBLE_SYNTHETIC_SPEECH", p_spoof: 0.92 },
  ] };
  panel.$("spAudioProviderSelect").value = "profile:provider-a";
  const pcm = new Float32Array(64000).fill(0.1);
  const first = panel.analyze(pcm);
  await tick();
  const request = panel.uploads[0];
  assert.equal(request.payload.payload.provider, "profile:provider-a");
  panel.settings({ audioProfiles: { oldValue: [profile], newValue: [checked] } });
  request.resolve({ ok: true, clientAnalysisId: request.payload.payload.clientAnalysisId, report });
  await first;
  assert.equal(panel.$("reportEngineBadge").textContent, "Fixture Audio API");
  assert.deepEqual(panel.mounted[0].report.windows, []);

  const next = panel.analyze(pcm);
  await tick();
  panel.settings({ audioProfiles: { oldValue: [checked], newValue: [{ ...checked, updatedAt: 31 }] } });
  const pending = panel.uploads[1];
  pending.resolve({ ok: true, clientAnalysisId: pending.payload.payload.clientAnalysisId, report });
  await next;
  assert.equal(panel.mounted.length, 1);
  assert.match(panel.$("audioForensicStatusBanner").textContent, /provider settings changed/);
});

test("the service worker tags the reply and broadcast while keeping configuration private", async () => {
  const { store, send, runtime } = installChromeMock();
  const broadcasts = [];
  runtime.sendMessage = async message => broadcasts.push(message);
  Object.assign(store, {
    moodyLensServerUrl: "https://example.test", moodyLensApiKey: "private-fixture-key",
    moodyLensUpdatedAt: 42, audioEngineMode: "moodylens",
  });
  await import("../background.js");
  globalThis.fetch = async () => Response.json({
    media_type: "audio", fake_probability: 0.18, verdict: "likely_real",
    scores: [{ model: "Fixture", task: "synthetic_speech", fake_probability: 0.18 }],
    segments: [{ start: 0, end: 4, fake_probability: 0.18 }],
  });
  const id = crypto.randomUUID();
  const message = { type: "AUDIO_TRIGGER_DEEP_ANALYSIS", payload: {
    clientAnalysisId: id, pcm_b64: encodeAudioPcm(new Float32Array(64000)), duration_sec: 4, sample_rate: 16000,
  } };
  const rejected = await send(message, { url: "https://example.test/content" });
  assert.equal(rejected.ok, false);
  const result = await send(message, { url: EXT_URL + "frontend/sidepanel.html" });
  assert.equal(result.ok, true);
  assert.equal(result.clientAnalysisId, id);
  assert.equal(result.serverRevision, 42);
  assert.equal(result.report.engine, "moodylens_server");
  assert.equal(store.moodyLensVerificationState, "verified");
  assert.equal(broadcasts.find(message => message.type === "AUDIO_DEEP_ANALYSIS_COMPLETE").clientAnalysisId, id);
  assert.equal(store.lastAudioForensicReport.clientAnalysisId, undefined);
  assert.ok(!JSON.stringify(result).includes("private-fixture-key"));
});
