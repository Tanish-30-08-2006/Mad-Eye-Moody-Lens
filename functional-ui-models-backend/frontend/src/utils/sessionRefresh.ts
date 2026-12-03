import type { TokenResponse } from "../api/auth";
import type { StorageLike } from "./oauthState";

export const ACCESS_TOKEN_STORAGE_KEY = "mml_access_token";
export const REFRESH_TOKEN_STORAGE_KEY = "mml_refresh_token";
export const DEFAULT_REFRESH_BUFFER_MS = 60_000;

let inFlightRefresh: Promise<TokenResponse> | null = null;
const failedRefreshTokens = new Set<string>();

export function resetRefreshStateForTest(): void {
  inFlightRefresh = null;
  failedRefreshTokens.clear();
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
  localStore?.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
  if (refreshToken && refreshToken.trim()) {
    failedRefreshTokens.delete(refreshToken.trim());
    sessionStore?.setItem(REFRESH_TOKEN_STORAGE_KEY, refreshToken.trim());
  }
}

export function clearSessionTokens(
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
): void {
  localStore?.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  sessionStore?.removeItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function getStoredAccessToken(localStore: StorageLike | null): string | null {
  return localStore?.getItem(ACCESS_TOKEN_STORAGE_KEY) ?? null;
}

export function getStoredRefreshToken(sessionStore: StorageLike | null): string | null {
  return sessionStore?.getItem(REFRESH_TOKEN_STORAGE_KEY) ?? null;
}

export async function refreshSessionSingleFlight(
  refreshFn: (refreshToken: string) => Promise<TokenResponse>,
  localStore: StorageLike | null,
  sessionStore: StorageLike | null,
): Promise<TokenResponse | null> {
  const refreshToken = getStoredRefreshToken(sessionStore);
  if (!refreshToken) {
    clearSessionTokens(localStore, sessionStore);
    return null;
  }

  // Prevent infinite retry loops for an already-failed refresh token.
  if (failedRefreshTokens.has(refreshToken)) {
    clearSessionTokens(localStore, sessionStore);
    return null;
  }

  if (inFlightRefresh) {
    try {
      return await inFlightRefresh;
    } catch {
      return null;
    }
  }

  inFlightRefresh = (async () => {
    try {
      const data = await refreshFn(refreshToken);
      storeSessionTokens(data.access_token, data.refresh_token, localStore, sessionStore);
      return data;
    } catch (err) {
      failedRefreshTokens.add(refreshToken);
      clearSessionTokens(localStore, sessionStore);
      throw err;
    } finally {
      inFlightRefresh = null;
    }
  })();

  try {
    return await inFlightRefresh;
  } catch {
    return null;
  }
}
