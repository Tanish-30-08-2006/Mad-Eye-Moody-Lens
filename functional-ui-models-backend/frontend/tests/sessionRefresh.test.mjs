import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  clearSessionTokens,
  computeRefreshDelayMs,
  decodeJwtExpiryMs,
  getTransientFailureCount,
  refreshSessionSingleFlight,
  refreshSessionSingleFlightWithStatus,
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

test("refreshSessionSingleFlight clears session on 401 failure and avoids retry loops", async () => {
  resetRefreshStateForTest();
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  storeSessionTokens("expired-access", "revoked-refresh", local, session);

  let callCount = 0;
  const failingFn = async () => {
    callCount += 1;
    throw Object.assign(new Error("401 revoked"), { status: 401 });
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

test("transient 500/503/network errors preserve session tokens, support recovery, and bound retries", async () => {
  resetRefreshStateForTest();
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  storeSessionTokens("valid-access-1", "valid-refresh-1", local, session);

  let mode = "503";
  let callCount = 0;
  const flakyFn = async () => {
    callCount += 1;
    if (mode === "503") {
      throw Object.assign(new Error("Database unavailable"), { status: 503 });
    }
    if (mode === "network") {
      throw new TypeError("Failed to fetch");
    }
    return {
      access_token: "recovered-access",
      refresh_token: "recovered-refresh",
      token_type: "bearer",
      expires_in: 900,
      user: {
        email: "user@test.org",
        role: "journalist",
        role_status: "active",
        requested_role: null,
        subscription_tier: "journalist_pro",
        permissions: [],
        is_anonymous: false,
      },
    };
  };

  // 1. 503 outage retains both tokens and returns transient status with backoff
  const o1 = await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 3 });
  assert.equal(o1.status, "transient");
  assert.equal(o1.retriesExhausted, false);
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "valid-access-1");
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), "valid-refresh-1");
  assert.equal(getTransientFailureCount("valid-refresh-1"), 1);

  // 2. Network disconnect also preserves tokens without permanently failing token
  mode = "network";
  const o2 = await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 3 });
  assert.equal(o2.status, "transient");
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "valid-access-1");
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), "valid-refresh-1");
  assert.equal(getTransientFailureCount("valid-refresh-1"), 2);

  // 3. Recovery once server comes back returns refreshed session and clears failure counter
  mode = "ok";
  const o3 = await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 3 });
  assert.equal(o3.status, "refreshed");
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "recovered-access");
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), "recovered-refresh");
  assert.equal(getTransientFailureCount("valid-refresh-1"), 0);

  // 4. Repeated transient outages stop retrying cleanly once bounded budget is reached, without deleting storage
  mode = "503";
  callCount = 0;
  await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 2 });
  const exhausted = await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 2 });
  assert.equal(exhausted.status, "transient");
  assert.equal(exhausted.retriesExhausted, true);
  const skipped = await refreshSessionSingleFlightWithStatus(flakyFn, local, session, { maxTransientRetries: 2 });
  assert.equal(skipped.status, "transient");
  assert.equal(skipped.retriesExhausted, true);
  assert.equal(callCount, 2);
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "recovered-access");
});

test("in-flight refresh from User A cannot overwrite newer User B session or logout state", async () => {
  resetRefreshStateForTest();
  const local = makeMemoryStorage();
  const session = makeMemoryStorage();
  storeSessionTokens("access-A", "refresh-A", local, session);

  let resolveUserARefresh;
  const userARefreshPromise = refreshSessionSingleFlightWithStatus(
    async () =>
      await new Promise((resolve) => {
        resolveUserARefresh = resolve;
      }),
    local,
    session
  );

  // While User A's refresh is in-flight, User A logs out and User B logs in
  clearSessionTokens(local, session);
  storeSessionTokens("access-B", "refresh-B", local, session);

  // User B starts their own refresh concurrently; must NOT piggyback on User A's promise!
  let userBCallCount = 0;
  const userBResult = await refreshSessionSingleFlightWithStatus(
    async (tok) => {
      userBCallCount += 1;
      assert.equal(tok, "refresh-B");
      return {
        access_token: "access-B2",
        refresh_token: "refresh-B2",
        token_type: "bearer",
        expires_in: 900,
        user: {
          email: "b@test.org",
          role: "enterprise_admin",
          role_status: "active",
          requested_role: null,
          subscription_tier: "enterprise_suite",
          permissions: [],
          is_anonymous: false,
        },
      };
    },
    local,
    session
  );
  assert.equal(userBCallCount, 1);
  assert.equal(userBResult.status, "refreshed");

  // Now User A's stale refresh finishes with User A's new tokens — MUST NOT overwrite User B!
  resolveUserARefresh({
    access_token: "access-A2-STALE",
    refresh_token: "refresh-A2-STALE",
    token_type: "bearer",
    expires_in: 900,
    user: {
      email: "a@test.org",
      role: "public",
      role_status: "active",
      requested_role: null,
      subscription_tier: "community",
      permissions: [],
      is_anonymous: false,
    },
  });

  const staleOutcome = await userARefreshPromise;
  assert.equal(staleOutcome.status, "stale");
  assert.equal(local.getItem(ACCESS_TOKEN_STORAGE_KEY), "access-B2");
  assert.equal(session.getItem(REFRESH_TOKEN_STORAGE_KEY), "refresh-B2");
});
