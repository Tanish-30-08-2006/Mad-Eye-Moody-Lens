import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { classifyC2pa, makeResult, checkProvenance } from "../../../../Browser_Extension/frontend/provenance/provenance-core.js";

function manifest(success, state = "Valid", failure = ["signingCredential.untrusted"]) {
  return { kind: "manifest", store: {
    active_manifest: "m", manifests: { m: {} }, validation_state: state,
    validation_results: { activeManifest: { success: success.map(code => ({ code })), failure: failure.map(code => ({ code })) } },
  } };
}

test("provenance requires both signature and binding evidence and bounds diagnostics", async () => {
  for (const [status, signature, trust] of [
    ["verified", "valid", "trusted"], ["untrusted_signer", "valid", "untrusted"],
    ["invalid", "invalid", "unknown"], ["no_credentials", "absent", "unknown"],
    ["unsupported_format", "unknown", "unknown"], ["unavailable", "unknown", "unknown"],
  ]) {
    assert.equal(makeResult(status).signatureStatus, signature);
    assert.equal(makeResult(status).signerTrust, trust);
    assert.equal(makeResult(status).actionsTruncated, false);
    assert.equal(makeResult(status).metadataInspected, false);
    assert.equal(makeResult(status).remoteManifestNotFetched, false);
  }
  assert.equal(classifyC2pa(undefined).status, "unavailable");
  assert.equal(classifyC2pa({ kind: "manifest" }).status, "unavailable");
  for (const codes of [[], ["claimSignature.validated"], ["assertion.dataHash.match"]])
    assert.equal(classifyC2pa(manifest(codes)).status, "unavailable");
  const outcome = manifest(["claimSignature.validated", "assertion.dataHash.match"]);
  assert.equal(classifyC2pa(outcome).status, "untrusted_signer");
  outcome.store.manifests = {};
  assert.equal(classifyC2pa(outcome).status, "unavailable");
  outcome.store.manifests = { m: {} };
  outcome.store.validation_state = "Invalid";
  assert.equal(classifyC2pa(outcome).status, "invalid");
  const trusted = manifest(["claimSignature.validated", "assertion.dataHash.match", "signingCredential.trusted"], "Trusted", []);
  trusted.store.validation_results.ingredientDeltas = [
    { validationDeltas: { success: [{ code: "ingredient.ok" }], informational: [{ code: "ingredient.info" }], failure: [{ code: "ingredient.fail" }] } },
    {},
  ];
  trusted.store.validation_results.activeManifest.informational = [null, {}, { code: 123 }, { code: "x".repeat(200) }];
  const result = classifyC2pa(trusted);
  assert.equal(result.status, "verified");
  assert.ok(!result.reasons.includes("Stryker was here"));
  for (const code of ["ingredient.ok", "ingredient.info", "ingredient.fail", "x".repeat(160)]) assert.ok(result.reasons.includes(code));
  trusted.store.validation_results.activeManifest.informational = Array.from({ length: 140 }, (_, i) => ({ code: `code${i}` }));
  assert.equal(classifyC2pa(trusted).reasons.length, 128);
  trusted.store.validation_results.ingredientDeltas = Array.from({ length: 65 }, (_, i) => ({ validationDeltas: { success: [{ code: `delta${i}` }] } }));
  trusted.store.validation_results.activeManifest.informational = [];
  assert.ok(!classifyC2pa(trusted).reasons.includes("delta64"));
  const unknown = manifest(["claimSignature.validated", "assertion.dataHash.match", "signingCredential.trusted"], "Unknown", []);
  assert.equal(classifyC2pa(unknown).status, "unavailable");
  assert.equal(classifyC2pa(unknown).diagnosticCode, "validation_incomplete");
  unknown.store.validation_results.activeManifest.failure = [{ code: "signingCredential.untrusted" }];
  assert.equal(classifyC2pa(unknown).status, "unavailable");
  const signal = new AbortController().signal;
  const bytes = await readFile(new URL("../../../../Browser_Extension/backend/tests/fixtures/provenance/signed.png", import.meta.url));
  let seenVerifySignal;
  const failedVerify = await checkProvenance("x", {
    signal,
    acquire: async (source, options) => { assert.equal(options.signal, signal); return { bytes }; },
    verify: async (data, format, options) => { seenVerifySignal = options.signal; throw new Error("offline"); },
  });
  assert.equal(failedVerify.diagnosticCode, "check_failed");
  assert.equal(seenVerifySignal, signal);
  assert.equal((await checkProvenance("x", { acquire: async () => { throw null; } })).diagnosticCode, "bytes_unavailable");
  const rejected = await checkProvenance("x", { acquire: async () => { throw { code: "source_rejected" }; } });
  assert.equal(rejected.diagnosticCode, "source_rejected");
  const failed = await checkProvenance("x", { acquire: async () => { throw {}; } });
  assert.equal(failed.diagnosticCode, "bytes_unavailable");
});
