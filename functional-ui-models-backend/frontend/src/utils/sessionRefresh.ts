import type { TokenResponse } from "../api/auth";
import type { StorageLike } from "./oauthState";

export const ACCESS_TOKEN_STORAGE_KEY = "mml_access_token";
export const REFRESH_TOKEN_STORAGE_KEY = "mml_refresh_token";
export const DEFAULT_REFRESH_BUFFER_MS = 60_000;
export const DEFAULT_MAX_TRANSIENT_RETRIES = 5;
export const DEFAULT_RETRY_BASE_DELAY_MS = 1_000;
export const DEFAULT_RETRY_MAX_DELAY_MS = 30_000;

export interface RefreshOptions {
  maxTransientRetries?: number;
  baseRetryDelayMs?: number;
  maxRetryDelayMs?: number;
}

export type RefreshSessionOutcome =
  | { status: "refreshed"; data: TokenResponse }
  | { status: "invalid" }
  | { status: "transient"; retryAfterMs: number; retriesExhausted: boolean }
  | { status: "stale" }
  | { status: "no_token" };

interface InFlightRefreshEntry {
  generation: number;
  refreshToken: string;
  promise: Promise<RefreshSessionOutcome>;
}

let sessionGeneration = 0;
let inFlightRefresh: InFlightRefreshEntry | null = null;
const failedRefreshTokens = new Set<string>();
const transientFailureCounts = new Map<string, number>();

export function resetRefreshStateForTest(): void {
  sessionGeneration = 0;
  inFlightRefresh = null;
  failedRefreshTokens.clear();
  transientFailureCounts.clear();
}

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function getTransientFailureCount(refreshToken: string): number {
  return transientFailureCounts.get(refreshToken) ?? 0;
}

export function isCredentialRejectionError(err: unknown): boolean {
  const status = (err as { status?: unknown } | null)?.status;
  return status === 401 || status === 403;
}

export function computeTransientRetryDelayMs(
  failureCount: number,
  baseDelayMs: number = DEFAULT_RETRY_BASE_DELAY_MS,
  maxDelayMs: number = DEFAULT_RETRY_MAX_DELAY_MS,
): number {
  const safeCount = Math.max(1, failureCount);
  const exp = Math.min(safeCount - 1, 10);
  return Math.min(maxDelayMs, Math.max(0, baseDelayMs * 2 ** exp));
}

export function decodeJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const json = atob(b64 + pad);
    const parsed = JSON.parse(json) as { exp?: unknown };
    if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp)) {
      return null;
    }
    return parsed.exp * 1000;
  } catch {
    return null;
  }
}

export function computeRefreshDelayMs(
  accessToken: string | null | undefined,
  nowMs: number = Date.now(),
  bufferMs: number = DEFAULT_REFRESH_BUFFER_MS,
): number | null {
  const expMs = decodeJwtExpiryMs(accessToken);
  if (expMs === null) return null;
  const delay = expMs - nowMs - bufferMs;
  return delay <= 0 ? 0 : delay;
}

export function storeSessionTokens(
  accessToken: string,
  refreshToken: string | null | undefined,
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
): void {
  sessionGeneration += 1;
  localStore?.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
  if (refreshToken && refreshToken.trim()) {
    const clean = refreshToken.trim();
    failedRefreshTokens.delete(clean);
    transientFailureCounts.delete(clean);
    sessionStore?.setItem(REFRESH_TOKEN_STORAGE_KEY, clean);
  }
}

export function clearSessionTokens(
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
): void {
  sessionGeneration += 1;
  inFlightRefresh = null;
  localStore?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  sessionStore?.removeItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function getStoredAccessToken(localStore: StorageLike | null): string | null {
  return localStore?.getItem(ACCESS_TOKEN_STORAGE_KEY) ?? null;
}

export function getStoredRefreshToken(sessionStore: StorageLike | null): string | null {
  return sessionStore?.getItem(REFRESH_TOKEN_STORAGE_KEY) ?? null;
}

export async function refreshSessionSingleFlightWithStatus(
  refreshFn: (refreshToken: string) => Promise<TokenResponse>,
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
  options: RefreshOptions = {},
): Promise<RefreshSessionOutcome> {
  const attemptGeneration = sessionGeneration;
  const refreshToken = getStoredRefreshToken(sessionStore);
  if (!refreshToken) {
    if (getStoredAccessToken(localStore)) {
      clearSessionTokens(localStore, sessionStore);
    }
    return { status: "no_token" };
  }

  // Prevent infinite retry loops for an already-invalidated (401/403) refresh token.
  if (failedRefreshTokens.has(refreshToken)) {
    if (sessionGeneration === attemptGeneration && getStoredRefreshToken(sessionStore) === refreshToken) {
      clearSessionTokens(localStore, sessionStore);
    }
    return { status: "invalid" };
  }

  const maxTransientRetries = options.maxTransientRetries ?? DEFAULT_MAX_TRANSIENT_RETRIES;
  const baseRetryDelayMs = options.baseRetryDelayMs ?? DEFAULT_RETRY_BASE_DELAY_MS;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_RETRY_MAX_DELAY_MS;

  const existingFailures = transientFailureCounts.get(refreshToken) ?? 0;
  if (existingFailures >= maxTransientRetries) {
    return {
      status: "transient",
      retryAfterMs: computeTransientRetryDelayMs(existingFailures, baseRetryDelayMs, maxRetryDelayMs),
      retriesExhausted: true,
    };
  }

  if (
    inFlightRefresh &&
    inFlightRefresh.generation === attemptGeneration &&
    inFlightRefresh.refreshToken === refreshToken
  ) {
    return await inFlightRefresh.promise;
  }

  let entry!: InFlightRefreshEntry;
  const promise = (async (): Promise<RefreshSessionOutcome> => {
    try {
      const data = await refreshFn(refreshToken);

      // Guard against session logout or account switch while the request was in flight.
      const stillCurrent =
        sessionGeneration === attemptGeneration &&
        getStoredRefreshToken(sessionStore) === refreshToken;
      if (!stillCurrent) {
        return { status: "stale" };
      }

      transientFailureCounts.delete(refreshToken);
      storeSessionTokens(data.access_token, data.refresh_token, localStore, sessionStore);
      return { status: "refreshed", data };
    } catch (err) {
      const stillCurrent =
        sessionGeneration === attemptGeneration &&
        getStoredRefreshToken(sessionStore) === refreshToken;
      if (!stillCurrent) {
        return { status: "stale" };
      }

      if (isCredentialRejectionError(err)) {
        failedRefreshTokens.add(refreshToken);
        transientFailureCounts.delete(refreshToken);
        clearSessionTokens(localStore, sessionStore);
        return { status: "invalid" };
      }

      // Transient network / 5xx error: preserve session tokens and compute controlled backoff.
      const nextCount = (transientFailureCounts.get(refreshToken) ?? 0) + 1;
      transientFailureCounts.set(refreshToken, nextCount);
      return {
        status: "transient",
        retryAfterMs: computeTransientRetryDelayMs(nextCount, baseRetryDelayMs, maxRetryDelayMs),
        retriesExhausted: nextCount >= maxTransientRetries,
      };
    } finally {
      if (inFlightRefresh === entry) {
        inFlightRefresh = null;
      }
    }
  })();

  entry = {
    generation: attemptGeneration,
    refreshToken,
    promise,
  };
  inFlightRefresh = entry;

  return await promise;
}

export async function refreshSessionSingleFlight(
  refreshFn: (refreshToken: string) => Promise<TokenResponse>,
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
  options: RefreshOptions = {},
): Promise<TokenResponse | null> {
  const outcome = await refreshSessionSingleFlightWithStatus(refreshFn, localStore, sessionStore, options);
  return outcome.status === "refreshed" ? outcome.data : null;
}
