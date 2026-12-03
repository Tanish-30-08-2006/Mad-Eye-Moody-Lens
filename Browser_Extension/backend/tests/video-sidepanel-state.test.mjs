import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { mountVideoReport } from "../../frontend/video-report-panel.mjs";
import { Element, makeDocument } from "./video-ui-fixture.mjs";
const source = await readFile(new URL("../../frontend/sidepanel.js", import.meta.url), "utf8");
// Execute the actual video pane, supplying its imports and the other panes' services.
const pane = source.slice(source.indexOf("let selectedVideo = null;"), source.indexOf("function clearAudioReport()"))
  .replace('import("./video-report-panel.mjs")', "Promise.resolve({ mountVideoReport })");
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
async function harness() {
  const doc = makeDocument(); doc.autoMedia = true;
  const $ = id => doc.getElementById(id); $("spVideoProviderSelect").value = "bitmind";
  const revoked = [], requests = [], files = []; let response = async payload => ({ ok: true, data: {
    provider: payload.provider, isAI: false, confidence: 0, verdict: "uncertain", durationMs: 0,
    evidenceSource: "captured_frames", evidenceTimeUnit: "seconds",
    frameBreakdown: payload.frames?.map(f => ({ timestamp: f.timestamp, confidence: 0, isAI: false })) ?? [],
  } });
  class MediaURL extends URL { static createObjectURL(file) { files.push(file); return `blob:file-${files.length}`; } static revokeObjectURL(url) { revoked.push(url); } }
  class Reader { readAsDataURL() { queueMicrotask(() => { this.result = "data:image/png;base64,YQ=="; this.onloadend(); }); } abort() { this.result = null; this.onloadend?.(); } }
  const window = new Element("window", doc);
  const context = vm.createContext({ $, document: doc, window, URL: MediaURL, FileReader: Reader, AbortController, setTimeout, clearTimeout,
    console: { warn() {} }, mountVideoReport,
    chrome: { permissions: { request: async () => true } },
    send: async message => { requests.push(message); return message.type === "SCAN_VIDEO" ? response(message.payload) : { ok: true }; },
    getActiveWebPageReferrer: async () => "https://example.test/", getImageMimeType: f => f.type,
    getDroppedFile: d => d.files[0], initSettingsPane: async () => {}, loadHistory: async () => {},
    showErrorBanner: (id, pfx, msg) => { $(id).textContent = `${pfx}${msg}`; $(id).style.display = "block"; },
    clearErrorBanner: id => { $(id).textContent = ""; $(id).style.display = "none"; },
  });
  vm.runInContext(pane, context); await tick();
  return { $, doc, window, revoked, requests, context, setResponse(fn) { response = fn; },
    file(name = "clip.webm", type = "video/webm") { const file = { name, type, size: 1024 }; context.file = file; vm.runInContext("handleVideoFile(file)", context); return file; },
    run: code => vm.runInContext(code, context), cleanup: () => window.fire("pagehide") };
}
test("clear during preparation aborts event waits and releases the old preview URL", async () => {
  const h = await harness(); h.doc.autoMedia = false; h.file(); const selection = h.run("selectedVideo");
  await h.$("btnClearVideo").click(); await selection.ready;
  assert.equal(selection.controller.signal.aborted, true); assert.deepEqual(h.revoked, ["blob:file-1"]);
  assert.equal(h.$("videoPreviewPlayer").listeners.get("loadedmetadata").size, 0);
  assert.equal(h.$("btnAnalyzeVideo").disabled, false); assert.equal(h.$("videoEvidence").hidden, true);
  await h.cleanup(); assert.equal(h.revoked.length, 1);
});
test("late success cannot replace a newer scan or re-enable its busy button", async () => {
  const h = await harness(), first = deferred(), second = deferred(); let count = 0;
  h.setResponse(() => (++count === 1 ? first.promise : second.promise)); h.file(); await h.run("selectedVideo.ready");
  const old = h.$("btnAnalyzeVideo").click(); await tick();
  h.file("next.webm"); await h.run("selectedVideo.ready"); const latest = h.$("btnAnalyzeVideo").click(); await tick();
  first.resolve({ ok: true, data: { verdict: "likely_ai", isAI: true } }); await old;
  assert.equal(h.$("btnAnalyzeVideo").disabled, true); assert.ok(!h.$("videoVerdict").textContent.includes("LIKELY AI"));
  second.resolve({ ok: true, data: { verdict: "uncertain", isAI: true, confidence: 0 } }); await latest;
  assert.equal(h.$("videoVerdict").textContent, "UNCERTAIN / INCONCLUSIVE"); assert.equal(h.$("videoConfidence").textContent, "0%");
  assert.equal(h.$("btnAnalyzeVideo").disabled, false); await h.cleanup();
});
test("clearing an in-flight request ignores late failure and disables its export", async () => {
  const h = await harness(), pending = deferred(); h.setResponse(() => pending.promise); h.file(); await h.run("selectedVideo.ready");
  const scan = h.$("btnAnalyzeVideo").click(); await tick(); await h.$("btnClearVideo").click();
  pending.reject(new Error("obsolete failure")); await scan;
  assert.equal(h.$("videoResultCard").style.display, "none"); assert.equal(h.$("videoEvidence").hidden, true);
  await h.$("downloadVideoReport").click(); assert.equal(h.doc.downloads.length, 0); await h.cleanup();
});
test("provider or URL replacement invalidates results and page close releases the preview", async () => {
  const h = await harness(); h.file(); await h.run("selectedVideo.ready"); await h.$("btnAnalyzeVideo").click();
  assert.equal(h.$("videoEvidence").hidden, false);
  h.$("spVideoProviderSelect").value = "zerotrue"; await h.$("spVideoProviderSelect").fire("change");
  assert.equal(h.$("videoEvidence").hidden, true);
  h.$("spVideoUrlInput").value = "https://example.test/video.mp4"; await h.$("spVideoUrlInput").fire("input");
  assert.deepEqual(h.revoked, ["blob:file-1"]); assert.equal(h.run("selectedVideo"), null);
  h.file(); await h.run("selectedVideo.ready"); await h.cleanup(); assert.equal(h.revoked.length, 2);
});
test("decode errors and denied host permissions make no detector request and allow retry", async () => {
  const h = await harness(); h.doc.autoMedia = false; h.file(); const prepared = h.run("selectedVideo.ready");
  await h.$("videoPreviewPlayer").fire("error"); await prepared; await h.$("btnAnalyzeVideo").click();
  assert.equal(h.requests.filter(r => r.type === "SCAN_VIDEO").length, 0); assert.match(h.$("videoVerdict").textContent, /Analysis failed/);
  h.run('chrome.permissions.request = async () => false'); h.$("spVideoUrlInput").value = "https://example.test/video.mp4";
  await h.$("spVideoUrlInput").fire("input"); await h.$("btnAnalyzeVideo").click();
  assert.match(h.$("videoExplanation").textContent, /site access/); assert.equal(h.$("btnAnalyzeVideo").disabled, false); await h.cleanup();
});
test("unsupported non-video file is rejected with error banner and revokes any old video preview", async () => {
  const h = await harness(); h.file(); await h.run("selectedVideo.ready"); h.file("still.png", "image/png");
  assert.equal(h.run("selectedVideo"), null);
  assert.deepEqual(h.revoked, ["blob:file-1"]); assert.equal(h.$("videoPreviewPlayer").src, "");
  assert.equal(h.$("videoStatusPill").textContent, "Unsupported file");
  assert.match(h.$("videoErrorBanner").textContent, /not a video/);
  await h.cleanup();
});
test("event timeout removes listeners and a subsequent wait can succeed", async () => {
  const h = await harness(); h.context.target = h.$("videoPreviewPlayer"); h.context.signal = new AbortController().signal;
  await assert.rejects(h.run('waitForVideoEvent(target, "seeked", signal, 1)'), /Timed out/);
  assert.equal(h.$("videoPreviewPlayer").listeners.get("seeked").size, 0);
  const waiting = h.run('waitForVideoEvent(target, "seeked", signal, 100)'); await h.$("videoPreviewPlayer").fire("seeked"); await waiting; await h.cleanup();
});
