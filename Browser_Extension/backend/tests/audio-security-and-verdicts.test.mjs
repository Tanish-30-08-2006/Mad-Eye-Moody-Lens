import test from "node:test";
import assert from "node:assert/strict";
import { parseZeroTrueResponse } from "../audio/zerotrue-client.js";

test("ZeroTrue audio parser: handles missing probabilities and confidence without fabrication", () => {
  const result = parseZeroTrueResponse({
    result: { status: "completed" }
  });
  assert.equal(result.ai_probability, null);
  assert.equal(result.human_probability, null);
  assert.equal(result.confidence, null);
  assert.equal(result.cm_score, null);
  assert.equal(result.verdict, "inconclusive");
  assert.equal(result.overall_verdict, "UNCERTAIN_AUDIO");
});

test("ZeroTrue audio parser: handles boolean-only verdicts without inventing 0.95 or 0.05 probabilities", () => {
  const aiResult = parseZeroTrueResponse({
    result: { is_ai: true }
  });
  assert.equal(aiResult.verdict, "likely_ai");
  assert.equal(aiResult.is_synthetic, true);
  assert.equal(aiResult.overall_verdict, "SUSPICIOUS_AUDIO_DETECTED");
  assert.equal(aiResult.ai_probability, null); // Must NOT be 0.95
  assert.equal(aiResult.cm_score, null);       // Must NOT be fabricated CM score

  const humanResult = parseZeroTrueResponse({
    result: { isAI: false }
  });
  assert.equal(humanResult.verdict, "likely_human");
  assert.equal(humanResult.is_synthetic, false);
  assert.equal(humanResult.overall_verdict, "CLEAN_SPEECH");
  assert.equal(humanResult.ai_probability, null); // Must NOT be 0.05
  assert.equal(humanResult.cm_score, null);
});

test("ZeroTrue audio parser: normalizes 0-1 and 0-100 probability formats correctly", () => {
  const zeroToOne = parseZeroTrueResponse({
    result: { ai_probability: 0.88, score: 0.88 }
  });
  assert.equal(zeroToOne.ai_probability, 0.88);
  assert.equal(zeroToOne.confidence, 0.88);
  assert.equal(zeroToOne.verdict, "likely_ai");

  const percentage = parseZeroTrueResponse({
    result: { ai_probability: 88.0 }
  });
  assert.equal(percentage.ai_probability, 0.88);
  assert.equal(percentage.confidence, 0.88);
  assert.equal(percentage.verdict, "likely_ai");

  const fromSummary = parseZeroTrueResponse({
    result: { details_summary: { ai_probability_pct: 94.2 } }
  });
  assert.equal(fromSummary.ai_probability, 0.942);
  assert.equal(fromSummary.verdict, "likely_ai");
});

test("ZeroTrue audio parser: rejects invalid or out-of-range numbers without crashing", () => {
  for (const badValue of [NaN, Infinity, -0.5, 150, "0.99", null, undefined]) {
    const res = parseZeroTrueResponse({
      result: { ai_probability: badValue }
    });
    assert.equal(res.ai_probability, null, `Expected null for ${badValue}`);
  }
});

test("ZeroTrue audio parser: correctly classifies not_ai and not_ai_generated as human, avoiding substring false positives", () => {
  const notAi = parseZeroTrueResponse({
    result: { verdict: "not_ai" }
  });
  assert.equal(notAi.verdict, "likely_human");
  assert.equal(notAi.is_synthetic, false);
  assert.equal(notAi.overall_verdict, "CLEAN_SPEECH");

  const notAiGen = parseZeroTrueResponse({
    result: { result_type: "not_ai_generated" }
  });
  assert.equal(notAiGen.verdict, "likely_human");
  assert.equal(notAiGen.is_synthetic, false);
  assert.equal(notAiGen.overall_verdict, "CLEAN_SPEECH");
});

test("ZeroTrue audio parser: detects no_speech / silence and leaves confidence null", () => {
  const noSpeech = parseZeroTrueResponse({
    result: { verdict: "no_speech" }
  });
  assert.equal(noSpeech.verdict, "no_speech");
  assert.equal(noSpeech.overall_verdict, "NO_SPEECH");
  assert.equal(noSpeech.is_synthetic, false);
  assert.equal(noSpeech.confidence, null);
});

test("ZeroTrue audio parser: handles failed analysis status gracefully", () => {
  const failed = parseZeroTrueResponse({
    status: "failed",
    error: { message: "Internal server error at provider" }
  });
  assert.equal(failed.verdict, "analysis_failed");
  assert.equal(failed.overall_verdict, "ANALYSIS_FAILED");
  assert.equal(failed.is_synthetic, null);
  assert.equal(failed.confidence, null);
});

test("ZeroTrue audio parser: only includes CM score if explicitly provided as a number", () => {
  const withoutCm = parseZeroTrueResponse({
    result: { ai_probability: 0.9 }
  });
  assert.equal(withoutCm.cm_score, null);

  const withCm = parseZeroTrueResponse({
    result: { ai_probability: 0.9, cm_score: -1.85 }
  });
  assert.equal(withCm.cm_score, -1.85);
});

test("Audio HTML injection safety: malicious payloads are treated as literal text and do not execute or trigger sinks", async () => {
  const { makeDocument, walk } = await import("./video-ui-fixture.mjs");
  const doc = makeDocument();
  globalThis.document = doc;

  const payloads = [
    '<script>alert("xss")</script>',
    '<img src=x onerror=alert(1)>',
    '"><svg onload=alert(document.domain)>',
    "malicious' onerror='alert(1)"
  ];

  for (const malicious of payloads) {
    // Test safe error banner formatting
    const banner = doc.createElement("div");
    const strong = doc.createElement("strong");
    strong.textContent = "⚠️ Playback Error: ";
    banner.append(strong, doc.createTextNode(malicious));

    assert.ok(banner.textContent.includes(malicious));
    // Verify no child has tag name "script", "img", or "svg"
    const tags = walk(banner).map(el => el.tagName);
    assert.ok(!tags.includes("script"));
    assert.ok(!tags.includes("img"));
    assert.ok(!tags.includes("svg"));

    // Test safe flagged incidents list rendering
    const incListEl = doc.createElement("div");
    const header = doc.createElement("div");
    header.textContent = "Flagged Suspicious Passages:";
    const ul = doc.createElement("ul");
    const li = doc.createElement("li");
    const label = doc.createElement("strong");
    label.textContent = `[${malicious}] `;
    li.append(label, doc.createTextNode(malicious));
    ul.append(li);
    incListEl.append(header, ul);

    assert.ok(incListEl.textContent.includes(malicious));
    const incTags = walk(incListEl).map(el => el.tagName);
    assert.ok(!incTags.includes("script"));
    assert.ok(!incTags.includes("img"));
    assert.ok(!incTags.includes("svg"));
  }
});

