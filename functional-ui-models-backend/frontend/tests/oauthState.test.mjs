import test from "node:test";
import assert from "node:assert/strict";
import {
  OAUTH_CREATED_AT_KEY,
  OAUTH_PKCE_VERIFIER_KEY,
  OAUTH_ROLE_STORAGE_KEY,
  OAUTH_STATE_STORAGE_KEY,
  OAUTH_STATE_TTL_MS,
  OAuthStateValidationError,
  consumeOAuthCallback,
  prepareOAuthAttempt,
  resetConsumedOAuthStatesForTest,
} from "../src/utils/oauthState.ts";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map.entries()),
  };
}

test("prepareOAuthAttempt stores cryptographic state, separate role, and PKCE challenge", async () => {
  resetConsumedOAuthStatesForTest();
  const storage = createMemoryStorage();
  const a1 = await prepareOAuthAttempt("journalist", storage, 1_000_000);
  const a2 = await prepareOAuthAttempt("journalist", createMemoryStorage(), 1_000_000);

  assert.notEqual(a1.state, a2.state);
  assert.ok(a1.state.length >= 32);
  assert.equal(a1.state.includes(":::"), false);
  assert.equal(storage.getItem(OAUTH_STATE_STORAGE_KEY), a1.state);
  assert.equal(storage.getItem(OAUTH_ROLE_STORAGE_KEY), "journalist");
  assert.equal(storage.getItem(OAUTH_PKCE_VERIFIER_KEY), a1.codeVerifier);
  assert.equal(storage.getItem(OAUTH_CREATED_AT_KEY), "1000000");
  assert.ok(a1.codeChallenge.length >= 43);
});

test("consumeOAuthCallback validates matching state, clears storage, and prevents replay", async () => {
  resetConsumedOAuthStatesForTest();
  const storage = createMemoryStorage();
  const attempt = await prepareOAuthAttempt("public", storage, 5_000);

  const params = new URLSearchParams({
    code: "4/auth-code-valid",
    state: attempt.state,
  });

  const result = consumeOAuthCallback(params, storage, 5_500);
  assert.equal(result.code, "4/auth-code-valid");
  assert.equal(result.role, "public");
  assert.equal(result.codeVerifier, attempt.codeVerifier);
  assert.deepEqual(storage.dump(), {});

  // Replay attempt with the same state/code must be rejected cleanly
  assert.throws(
    () => consumeOAuthCallback(params, storage, 6_000),
    (err) => err instanceof OAuthStateValidationError && /already been processed/i.test(err.message)
  );
});

test("consumeOAuthCallback rejects missing, mismatched, expired, or uninitiated callbacks and clears storage", async () => {
  resetConsumedOAuthStatesForTest();

  // 1. Missing state
  const s1 = createMemoryStorage();
  await prepareOAuthAttempt("govt_officer", s1, 10_000);
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ code: "4/abc" }), s1, 10_100),
    (err) => err instanceof OAuthStateValidationError && /missing the required state/i.test(err.message)
  );
  assert.deepEqual(s1.dump(), {});

  // 2. Mismatched state
  const s2 = createMemoryStorage();
  await prepareOAuthAttempt("enterprise_admin", s2, 10_000);
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ code: "4/abc", state: "forged-state" }), s2, 10_100),
    (err) => err instanceof OAuthStateValidationError && /state mismatch/i.test(err.message)
  );
  assert.deepEqual(s2.dump(), {});

  // 3. Expired state
  const s3 = createMemoryStorage();
  const expiredAttempt = await prepareOAuthAttempt("public", s3, 10_000);
  assert.throws(
    () =>
      consumeOAuthCallback(
        new URLSearchParams({ code: "4/abc", state: expiredAttempt.state }),
        s3,
        10_000 + OAUTH_STATE_TTL_MS + 1
      ),
    (err) => err instanceof OAuthStateValidationError && /expired/i.test(err.message)
  );
  assert.deepEqual(s3.dump(), {});

  // 4. Callback without stored OAuth attempt
  const s4 = createMemoryStorage();
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ code: "4/abc", state: "fresh-unseen-state" }), s4, 10_000),
    (err) => err instanceof OAuthStateValidationError && /No active Google sign-in attempt/i.test(err.message)
  );
});

test("consumeOAuthCallback ignores untrusted URL role overrides and handles provider error", async () => {
  resetConsumedOAuthStatesForTest();
  const storage = createMemoryStorage();
  const attempt = await prepareOAuthAttempt("public", storage, 20_000);

  // Attacker appends &role=govt_officer to callback URL — stored role remains 'public'
  const tamperedUrl = new URLSearchParams({
    code: "4/abc",
    state: attempt.state,
    role: "govt_officer",
  });
  const ok = consumeOAuthCallback(tamperedUrl, storage, 21_000);
  assert.equal(ok.role, "public");

  // Tampered state attempting :::govt_officer suffix fails exact comparison
  const s2 = createMemoryStorage();
  const a2 = await prepareOAuthAttempt("public", s2, 22_000);
  assert.throws(
    () =>
      consumeOAuthCallback(
        new URLSearchParams({ code: "4/abc", state: `${a2.state}:::govt_officer` }),
        s2,
        22_100
      ),
    OAuthStateValidationError
  );

  // Google error=access_denied clears storage and surfaces error
  const s3 = createMemoryStorage();
  await prepareOAuthAttempt("journalist", s3, 23_000);
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ error: "access_denied" }), s3, 23_100),
    (err) => err instanceof OAuthStateValidationError && /access_denied/i.test(err.message)
  );
  assert.deepEqual(s3.dump(), {});

  // Missing or malformed PKCE verifier is rejected even when state matches
  const s4 = createMemoryStorage();
  const a4 = await prepareOAuthAttempt("public", s4, 24_000);
  s4.removeItem(OAUTH_PKCE_VERIFIER_KEY);
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ code: "4/abc", state: a4.state }), s4, 24_100),
    (err) => err instanceof OAuthStateValidationError && /No active Google sign-in attempt/i.test(err.message)
  );
  assert.deepEqual(s4.dump(), {});

  const s5 = createMemoryStorage();
  const a5 = await prepareOAuthAttempt("public", s5, 25_000);
  s5.setItem(OAUTH_PKCE_VERIFIER_KEY, "too-short");
  assert.throws(
    () => consumeOAuthCallback(new URLSearchParams({ code: "4/abc", state: a5.state }), s5, 25_100),
    (err) => err instanceof OAuthStateValidationError && /PKCE verifier/i.test(err.message)
  );
  assert.deepEqual(s5.dump(), {});
});
