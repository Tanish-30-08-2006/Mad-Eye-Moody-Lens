import test from "node:test";
import assert from "node:assert/strict";
import {
  pcmToWavBlob, base64ToFloat32Array, extractErrorMessage,
  callZeroTrueUrlApi, callZeroTrueFileApi, testZeroTrueApiKey,
  parseZeroTrueResponse, normalizeZeroTrueImageResponse, normalizeZeroTrueVideoResponse,
} from "../../../../Browser_Extension/backend/audio/zerotrue-client.js";

test("PCM encoding retains a valid WAV header and clamped signed samples", async () => {
  const blob = pcmToWavBlob(new Float32Array([-2, -0.5, 0, 0.5, 2, NaN]), 8000);
  assert.equal(blob.type, "audio/wav");
  const buffer = await blob.arrayBuffer();
  const view = new DataView(buffer);
  const text = (start, length) => new TextDecoder().decode(new Uint8Array(buffer, start, length));
  assert.equal(text(0, 4), "RIFF");
  assert.equal(text(8, 4), "WAVE");
  assert.equal(text(12, 4), "fmt ");
  assert.equal(text(36, 4), "data");
  for (const [offset, expected] of [[4, 48], [16, 16], [24, 8000], [28, 16000], [40, 12]])
    assert.equal(view.getUint32(offset, true), expected);
  for (const [offset, expected] of [[20, 1], [22, 1], [32, 2], [34, 16]])
    assert.equal(view.getUint16(offset, true), expected);
  assert.deepEqual(Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true)),
    [-32768, -16384, 0, 16383, 32767, 0]);
  const samples = new Float32Array([-0.25, 0.5]);
  assert.deepEqual(base64ToFloat32Array(Buffer.from(samples.buffer).toString("base64")), samples);
});

test("ZeroTrue request guards reject unsafe inputs and incomplete scans without network access", async () => {
  const beforeFetch = globalThis.fetch;
  const beforeNow = Date.now;
  let calls = [];
  let responseBody = { status: "completed", result: { ai_probability: 0.8 } };
  let status = 200;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody), { status });
  };
  Date.now = () => 123456;
  try {
    for (const key of ["", "   ", null]) {
      await assert.rejects(callZeroTrueUrlApi("https://example.com/x.mp4", key));
      await assert.rejects(callZeroTrueFileApi(new Blob(["x"]), key));
      await assert.rejects(testZeroTrueApiKey(key));
    }
    for (const bad of ["not a URL", "ftp://example.com/x", "xhttp://example.com/x", "https://user:pass@example.com/x",
      "https://localhost/x", "https://a.localhost/x", "https://a.local/x", "http://0.1.2.3/x",
      "http://10.2.3.4/x", "http://10.0.0.255/x", "http://169.254.1.1/x", "http://172.16.1.1/x", "http://172.31.1.1/x",
      "http://192.168.1.1/x", "http://[::1]/x", "http://[::]/x", "http://[fc00::1]/x",
      "http://[fd00::1]/x", "http://[fe80::1]/x", "http://[fe90::1]/x", "http://[fea0::1]/x",
      "http://[feb0::1]/x", "http://[::ffff:192.168.1.1]/x"])
      await assert.rejects(callZeroTrueUrlApi(bad, "key"), bad);
    for (const file of [null, {}, new Blob([])]) await assert.rejects(callZeroTrueFileApi(file, "key"));
    assert.equal(calls.length, 0);
    for (const url of ["http://172.15.1.1/x", "http://172.32.1.1/x", "https://169.253.1.1/x",
      "https://192.167.1.1/x", "https://8.8.8.255/x", "http://[2001:4860::1]/x", "http://[2001:4860:fe80::1]/x", "https://example.com/x", "https://10.foo.bar.example/x", "https://8.254.1.1/x", "https://8.16.1.1/x", "https://8.168.1.1/x", "http://10.0.1.1e1/x"])
      assert.equal((await callZeroTrueUrlApi(url, " key ")).latencyMs, 0);
    assert.equal(calls.at(-1).init.body.get("api_key"), "key");
    calls = [];
    await callZeroTrueFileApi(new Blob(["payload"]), " key ", "clip.wav");
    const { url, init } = calls[0];
    assert.equal(url, "https://api.zerotrue.app/api/v1/analyze/file");
    assert.equal(init.method, "POST");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, "Bearer key");
    assert.equal(init.body.get("file").name, "clip.wav");
    assert.equal(await init.body.get("file").text(), "payload");
    assert.equal(init.body.get("api_key"), "key");
    assert.equal(init.body.get("is_private_scan"), "false");
    assert.equal(init.body.get("is_deep_scan"), "false");
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal((await testZeroTrueApiKey(" key ")).ok, true);
    assert.equal(calls.at(-1).init.body.get("file").name, "probe.txt");
    assert.equal(calls.at(-1).init.body.get("file").type, "text/plain");
    for (const state of ["queued", "processing", "pending", "running", "failed", "canceled", "cancelled", "expired", "mystery"]) {
      responseBody = { data: { result: { status: state, id: "scan-1" } } };
      await assert.rejects(callZeroTrueUrlApi("https://example.com/x.mp4", "key"), new RegExp(state));
    }
    for (const code of [401, 403, 429, 500]) {
      status = code;
      responseBody = { detail: "provider rejected request" };
      await assert.rejects(callZeroTrueFileApi(new Blob(["x"]), "key"));
    }
    status = 502;
    responseBody = "<!DOCTYPE html><html>secret error page</html>";
    await assert.rejects(callZeroTrueFileApi(new Blob(["x"]), "key"), error => {
      assert.ok(!error.message.includes("secret error page"));
      return true;
    });
  } finally {
    globalThis.fetch = beforeFetch;
    Date.now = beforeNow;
  }
});

test("ZeroTrue response variants preserve probability boundaries and source evidence", () => {
  assert.equal(parseZeroTrueResponse(null).verdict, "inconclusive");
  assert.equal(parseZeroTrueResponse(undefined).verdict, "inconclusive");
  const parse = result => parseZeroTrueResponse({ result }, 17);
  for (const [p, verdict] of [[0, "likely_human"], [0.42, "likely_human"], [0.4201, "uncertain"],
    [0.5, "uncertain"], [0.5799, "uncertain"], [0.58, "likely_ai"], [1, "likely_ai"], [100, "likely_ai"]])
    assert.equal(parse({ ai_probability: p }).verdict, verdict);
  assert.equal(parse({ ai_probability: 0.5, is_ai: true }).verdict, "likely_ai");
  assert.equal(parse({ ai_probability: 0.49, is_ai: false }).verdict, "likely_human");
  assert.equal(parse({ ai_probability: 0.51, is_ai: false }).verdict, "uncertain");
  assert.equal(parse({ human_probability: 0.8 }).ai_probability, 0.19999999999999996);
  assert.equal(parse({ ai_probability: 0.8 }).human_probability, 0.19999999999999996);
  assert.equal(parse({ ai_probability: 0.49 }).confidence, 0.51);
  assert.equal(parse({ ai_probability: 0.51 }).confidence, 0.51);
  assert.equal(parse({ is_ai: true, confidence_pct: 78 }).confidence, 0.78);
  assert.equal(parse({ is_ai: false, confidence_percent: 82 }).confidence, 0.82);
  for (const field of ["combined_probability", "score"])
    assert.equal(parse({ [field]: 75 }).ai_probability, 0.75);
  assert.equal(parse({ details_summary: { ai_probability: 0.77 } }).ai_probability, 0.77);
  for (const [text, expected] of [[" likely--ai ", "likely_ai"], [" Human-Created ", "likely_human"],
    ["uncertain", "inconclusive"], ["unknown label", "inconclusive"], [123, "inconclusive"]])
    assert.equal(parse({ result_type: text }).verdict, expected);
  assert.equal(parse({ overall_assessment: "synthetic" }).verdict, "likely_ai");
  assert.equal(parse({ ai_probability: 0.49, is_ai: true }).verdict, "uncertain");
  assert.equal(parse({ ai_probability: 0.5, is_ai: false }).verdict, "uncertain");
  assert.equal(parse({ ai_probability: 0.51, result_type: "ai" }).verdict, "likely_ai");
  assert.equal(parse({ ai_probability: 0.49, result_type: "human" }).verdict, "likely_human");
  assert.equal(parse({ ai_probability: 0.7, human_probability: 0.6 }).human_probability, 0.6);
  assert.equal(parse({ ai_probability: 0.7, human_probability: 0.6 }).ai_probability, 0.7);
  assert.equal(parse({ ai_probability: 0.3, human_probability: 0.9 }).confidence, 0.9);
  assert.equal(parse({ ai_probability: 0.5 }).is_synthetic, false);
  assert.equal(parse({ ai_probability: 0.9, result_type: "no_speech" }).is_synthetic, false);
  assert.equal(parse({ ai_probability: 0.9, result_type: "no_speech" }).verdict, "no_speech");
  assert.equal(parse({ result_type: "uncertain", verdict: "ai_generated" }).verdict, "inconclusive");
  assert.equal(parse({ result_type: "unsupported", verdict: "human" }).verdict, "likely_human");
  assert.deepEqual(parse({}).signals, []);
  assert.deepEqual(parseZeroTrueResponse({ status: "failed" }).signals, []);
  assert.equal(parse({ cm_score: Infinity }).cm_score, null);
  assert.equal(parse({ cm_score: NaN }).cm_score, null);
  const raw = { data: { result: { ml_model: "m1", ai_probability: 0.8 }, signals: ["s"], metadata: { duration: 2 } } };
  const result = parseZeroTrueResponse(raw, 17);
  assert.equal(result.model_name, "ZeroTrue (m1)");
  assert.deepEqual(result.signals, ["s"]);
  assert.deepEqual(result.metadata, { duration: 2 });
  assert.equal(result.raw_response, raw);
  assert.equal(result.processing_time_ms, 17);
  assert.deepEqual(parseZeroTrueResponse({ signals: {}, metadata: { a: 1 } }).signals, []);
  assert.equal(parseZeroTrueResponse({ result: { status: "error", message: "failed", ml_model: "m" } }).verdict_label, "failed");
  for (const normalize of [normalizeZeroTrueImageResponse, normalizeZeroTrueVideoResponse]) {
    assert.equal(normalize({}).isAI, null);
    assert.equal(normalize(null).isAI, null);
    assert.equal(normalize(undefined).isAI, null);
    assert.equal(normalize({}).verdict, "uncertain");
    assert.equal(normalize({ ai_probability: 0.55 }).verdict, "uncertain");
    for (const field of ["ai_probability", "combined_probability", "score"])
      assert.equal(normalize({ [field]: 88 }).confidence, 0.88);
    assert.equal(normalize({ ai_probability: 1 }).confidence, 1);
    assert.equal(normalize({ human_probability: 80 }).confidence, 0.8);
    assert.equal(normalize({ human_probability: 1 }).confidence, 1);
    assert.equal(normalize({ isAI: true, confidence: 0.8 }).isAI, true);
    assert.equal(normalize({ is_ai: true, confidence: 1 }).confidence, 1);
    assert.equal(normalize({ is_ai: true, confidence: 0.8 }).isAI, true);
    assert.equal(normalize({ details_summary: { ai_probability: NaN } }).isAI, null);
    assert.equal(normalize({ verdict: "not--ai" }).isAI, false);
    assert.equal(normalize({ verdict: "human" }).isAI, false);
    assert.equal(normalize({ verdict: "synthetic_voice" }).isAI, true);
    assert.equal(normalize({ ai_probability: 0.5, result_type: "uncertain" }).isAI, true);
    assert.equal(normalize({ human_probability: 80 }).isAI, false);
    assert.equal(normalize({ is_ai: true, confidence_percent: 90 }).confidence, 0.9);
    assert.equal(normalize({ isAI: false, confidence_pct: 80 }).confidence, 0.8);
    assert.equal(normalize({ details_summary: { ai_probability: 1 } }).confidence, 1);
    assert.equal(normalize({ ai_probability: 100 }).confidence, 1);
    assert.equal(normalize({ verdict: "fake" }).isAI, true);
    assert.equal(normalize({ overall_assessment: "human created by camera" }).isAI, false);
    assert.equal(normalize({ result: { ai_probability: 0.9, ml_model: "v", feedback: "why" } }, 31).processingTimeMs, 31);
    assert.equal(normalize({ feedback: "why" }).explanation, "why");
  }
  assert.equal(normalizeZeroTrueImageResponse({ ai_probability: 0.6 }).verdict, "likely_ai");
  assert.equal(normalizeZeroTrueVideoResponse({ ai_probability: 0.58 }).verdict, "likely_ai");
  assert.equal(extractErrorMessage({ detail: [{ loc: ["body", "api_key"], msg: "required" }] }, 400), "api_key: required");
  assert.equal(extractErrorMessage({ raw: " " + "x".repeat(200) + " " }, 500).length, 150);
});
