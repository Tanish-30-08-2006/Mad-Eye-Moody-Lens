import test from "node:test";
import assert from "node:assert/strict";
import "../../../../Browser_Extension/backend/providers/provider-engine.js";
const P = globalThis.ProviderEngine;
const config = { ...P.DEFAULT_CUSTOM_CONFIG, endpoint: "https://example.com/detect", authType: "none" };

test("custom provider configuration enforces credential, header and mapping boundaries", () => {
  const valid = extra => P.validateCustomConfig({ ...config, ...extra });
  for (const extra of [
    { endpoint: "" }, { endpoint: 12 }, { endpoint: "bad url" }, { endpoint: "ftp://localhost/x" },
    { endpoint: "https://user@example.com/x" }, { endpoint: "https://:password@example.com/x" },
    { endpoint: "https://example.com/x#fragment" }, { authType: "invalid", apiKey: "key" },
    { authType: "bearer", apiKey: "   " }, { authType: "header", apiKey: "k", authHeaderName: "" },
    { authType: "header", apiKey: "k", authHeaderName: "bad header" },
    { authType: "header", apiKey: "k", authHeaderName: "Authorization" },
    { imageTransport: "invalid" }, { imageField: " " },
    { imageTransport: "binary", modelId: "m", modelHeaderName: "bad header" },
    { isAIPath: " ", labelPath: " " }, { additionalHeaders: "null" },
    { additionalHeaders: "[]" }, { additionalHeaders: "false" }, { additionalHeaders: "1" }, { additionalHeaders: "true" },
    { additionalHeaders: '{"bad header":"x"}' }, { additionalHeaders: '{"x-good":12}' },
    { authType: "header", apiKey: "k", authHeaderName: "X-Key", additionalHeaders: '{"x-key":"other"}' },
  ]) assert.throws(() => valid(extra), JSON.stringify(extra));
  assert.equal(valid({ authType: "header", apiKey: " k ", authHeaderName: " X-Key " }).authHeaderName, " X-Key ");
  assert.equal(valid({ imageTransport: "binary", imageField: "", modelId: "m", modelHeaderName: " X-Model " }).imageTransport, "binary");
  assert.equal(valid({ imageTransport: "binary", modelId: "", modelHeaderName: "bad header" }).modelId, "");
  assert.equal(valid({ labelPath: "", isAIPath: "flag" }).isAIPath, "flag");
  assert.equal(valid({ isAIPath: "", labelPath: "label" }).labelPath, "label");
  assert.equal(valid({ name: " " + "a".repeat(70) + " " }).name, "a".repeat(60));
  assert.equal(valid({ name: "" }).name, "Custom REST API");
  assert.equal(valid({ additionalHeaders: '{"x-api-key":"allowed-custom-header"}' }).authType, "none");
  assert.equal(valid({ additionalHeaders: '{"X-Custom":"ok"}' }).additionalHeaders, '{"X-Custom":"ok"}');
  assert.equal(valid({ authType: "none", authHeaderName: "bad header" }).authType, "none");
  assert.equal(valid({ authType: "header", apiKey: "key", additionalHeaders: '{"X-Custom":"ok"}' }).authType, "header");
  assert.equal(valid({ modelId: "m", modelHeaderName: "bad header", modelField: "choice" }).modelId, "m");
  assert.equal(valid({ imageTransport: "binary", imageField: "same", modelField: "same", modelId: "m" }).modelId, "m");
  assert.throws(() => valid({ endpoint: { toString: () => "https://example.com/" } }));

});

test("provider response mapping preserves Boolean precedence and numeric confidence boundaries", () => {
  for (const bad of [null, undefined, "", NaN, Infinity, -1, 101]) assert.equal(P.normalizeConfidence(bad), null);
  for (const [input, expected] of [[0, 0], [1, 1], [100, 1], ["82", 0.82]])
    assert.equal(P.normalizeConfidence(input), expected);
  assert.equal(P.getPath({}, "a.b"), undefined);
  assert.equal(P.getPath({ a: null }, "a.b"), undefined);
  assert.equal(P.getPath({ a: 3 }, ".a."), 3);
  assert.equal(P.getPath({}, 42), undefined);
  assert.equal(P.verdictFor(true, 0.6), "likely_ai");
  assert.equal(P.verdictFor(false, null), "likely_not_ai");
  const mapped = P.normalizeCustomResponse({ flag: false, label: "FAKE", confidence: 1, similarity: 0, model: " m ", explanation: " why " },
    { ...config, isAIPath: "flag" });
  assert.equal(mapped.isAI, false);
  assert.equal(mapped.similarity, 0);
  assert.equal(mapped.model, "m");
  assert.equal(mapped.explanation, "why");
  const numeric = P.normalizeCustomResponse({ label: 1 }, { ...config, isAIPath: "", aiLabels: " 1 ,", realLabels: "0" });
  assert.equal(numeric.isAI, true);
  assert.equal(P.normalizeCustomResponse({ label: " HUMAN " }, { ...config, isAIPath: "" }).isAI, false);
  assert.equal(P.normalizeCustomResponse({ label: "" }, { ...config, isAIPath: "", aiLabels: "fake," }).isAI, null);
  assert.equal(P.normalizeCustomResponse({}, { ...config, name: "", modelId: "fallback" }).model, "fallback");
  assert.equal(P.normalizeCustomResponse({}, { ...config, name: "" }).providerName, "Custom REST API");
  assert.equal(P.normalizeCustomResponse({}, config).model, "Custom model");
  assert.equal(P.normalizeCustomResponse({ model: " ", explanation: " " }, config).model, "Custom model");
  assert.equal(P.normalizeCustomResponse({ explanation: " " }, config).explanation, null);
  assert.equal(P.normalizeCustomResponse({ label: {} }, config).explanation, null);
  assert.equal(P.normalizeCustomResponse({ similarity: 0.8 }, config).similarity, 0.8);
  assert.equal(P.normalizeBitMindResponse({ model: " " }).model, "BitMind Oracle");
  assert.equal(P.normalizeBitMindResponse({ similarity: 0.8 }).similarity, 0.8);
  assert.equal(P.normalizeBitMindResponse(null).isAI, null);
  assert.equal(P.normalizeBitMindResponse({ isAI: "false", model: "", similarity: 0 }).isAI, null);
  assert.equal(P.normalizeBitMindResponse({ model: " m ", similarity: 0 }).model, "m");
  assert.equal(P.normalizeBitMindResponse({ similarity: 0 }).similarity, 0);
});
