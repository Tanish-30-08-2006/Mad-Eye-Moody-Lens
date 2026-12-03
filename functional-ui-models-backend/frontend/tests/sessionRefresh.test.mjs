import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  clearSessionTokens,
  computeRefreshDelayMs,
  decodeJwtExpiryMs,
  refreshSessionSingleFlight,
  resetRefreshStateForTest,
  storeSessionTokens,
} from "../src/utils/sessionRefresh.ts";

function makeMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    size: () => m.size,
  };
}

function fakeJwtWithExp(expSec) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "u@test.org", exp: expSec })}.sig`;
}

test("decodeJwtExpiryMs and computeRefreshDelayMs schedule refresh before expiry", () => {
  const nowMs = 1_700_000_000_000;
  const tok = fakeJwtWithExp(1_700_000_900); // +900s
  assert.equal(decodeJwtExpiryMs(tok), 1_700_000_900_000);
  // Default 60s buffer -> 840_000ms
  assert.equal(computeRefreshDelayMs(tok, nowMs), 840_000);

  // Within buffer -> 0ms (immediate)
  const soonTok = fakeJwtWithExp(1_700_000_030);
  assert.equal(computeRefreshDelayMs(soonTok, nowMs), 0);

  // Opaque/non-JWT token -> null (no stray timer)
  assert.equal(computeRefreshDelayMs("opaque-mock-token", nowMs), null);
});

test("refreshSessionSingleFlight deduplicates concurrent calls and rotates tokens", async () => {
  resetRefreshStateForTest();
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  storeSessionTokens("old-access", "old-refresh", local, session);

  let callCount = 0;
  const refreshFn = async (ref) => {
    callCount += 1;
    assert.equal(ref, "old-refresh");
    await new Promise((r) => setTimeout(r, 10));
    return {
      access_token: "new-access",
      refresh_token: "new-refresh",
      token_type: "bearer",
      expires_in: 900,
      user: {
        email: "user@test.org",
        role: "journalist",
        role_status: "active",
        requested_role: null,
        subscription_tier: "journalist_pro",
        permissions: ["analyze:heatmap"],
        is_anonymous: false,
      },
    };
  };

  const [r1, r2, r3] = await Promise.all([
    refreshSessionSingleFlight(refreshFn, local, session),
    refreshSessionSingleFlight(refreshFn, local, session),
    refreshSessionSingleFlight(refreshFn, local, session),
  ]);

  assert.equal(callCount, 1);
  assert.equal(r1?.access_token, "new-access");
  assert.equal(r2?.access_token, "new-access");
  assert.equal(r3?.access_token, "new-access");
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "new-access");
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), "new-refresh");
});

test("refreshSessionSingleFlight clears session on failure and avoids retry loops", async () => {
  resetRefreshStateForTest();
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  storeSessionTokens("expired-access", "revoked-refresh", local, session);

  let callCount = 0;
  const failingFn = async () => {
    callCount += 1;
    throw new Error("401 revoked");
  };

  const first = await refreshSessionSingleFlight(failingFn, local, session);
  assert.equal(first, null);
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), null);
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), null);

  // Even if caller somehow re-supplies same failed token, no retry loop occurs
  session.setItem(REFRESH_TOKEN_STORAGE_KEY, "revoked-refresh");
  const second = await refreshSessionSingleFlight(failingFn, local, session);
  assert.equal(second, null);
  assert.equal(callCount, 1);

  clearSessionTokens(local, session);
  assert.equal(local.size(), 0);
  assert.equal(session.size(), 0);
});
