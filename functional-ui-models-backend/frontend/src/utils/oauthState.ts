import type { UserRoleType } from "../api/auth";

export const OAUTH_STATE_STORAGE_KEY = "mml_oauth_state";
export const OAUTH_ROLE_STORAGE_KEY = "mml_selected_authority";
export const OAUTH_PKCE_VERIFIER_KEY = "mml_oauth_pkce_verifier";
export const OAUTH_CREATED_AT_KEY = "mml_oauth_created_at";
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const ALLOWED_ROLES = new Set<UserRoleType>([
  "public",
  "journalist",
  "enterprise_admin",
  "govt_officer",
]);

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PreparedOAuthAttempt {
  state: string;
  role: UserRoleType;
  codeVerifier: string;
  codeChallenge: string;
  createdAt: number;
}

export interface ValidatedOAuthCallback {
  code: string;
  state: string;
  role: UserRoleType;
  codeVerifier: string;
}

const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;

export function isValidPkceCodeVerifier(verifier: string | null | undefined): verifier is string {
  if (!verifier || typeof verifier !== "string") return false;
  return PKCE_VERIFIER_RE.test(verifier.trim());
}

export class OAuthStateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OAuthStateValidationError";
  }
}

const consumedStates = new Set<string>();

export function resetConsumedOAuthStatesForTest(): void {
  consumedStates.clear();
}

function getCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== "function") {
    throw new Error("Cryptographic random generator is unavailable in this browser.");
  }
  return c;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function generateCryptoRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  getCrypto().getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const c = getCrypto();
  if (!c.subtle || typeof c.subtle.digest !== "function") {
    throw new Error("Web Crypto SHA-256 is unavailable for PKCE generation.");
  }
  const encoded = new TextEncoder().encode(verifier);
  const digest = await c.subtle.digest("SHA-256", encoded);
  return bytesToBase64Url(new Uint8Array(digest));
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function clearStoredOAuthAttempt(storage: StorageLike): void {
  storage.removeItem(OAUTH_STATE_STORAGE_KEY);
  storage.removeItem(OAUTH_ROLE_STORAGE_KEY);
  storage.removeItem(OAUTH_PKCE_VERIFIER_KEY);
  storage.removeItem(OAUTH_CREATED_AT_KEY);
}

export function normalizeRoleChoice(role: string | null | undefined): UserRoleType {
  if (role && ALLOWED_ROLES.has(role as UserRoleType)) {
    return role as UserRoleType;
  }
  return "public";
}

export async function prepareOAuthAttempt(
  intendedRole: UserRoleType,
  storage: StorageLike,
  nowMs: number = Date.now(),
): Promise<PreparedOAuthAttempt> {
  const role = normalizeRoleChoice(intendedRole);
  const state = generateCryptoRandomToken(32);
  const codeVerifier = generateCryptoRandomToken(48);
  const codeChallenge = await createPkceChallenge(codeVerifier);

  storage.setItem(OAUTH_STATE_STORAGE_KEY, state);
  storage.setItem(OAUTH_ROLE_STORAGE_KEY, role);
  storage.setItem(OAUTH_PKCE_VERIFIER_KEY, codeVerifier);
  storage.setItem(OAUTH_CREATED_AT_KEY, String(nowMs));

  return {
    state,
    role,
    codeVerifier,
    codeChallenge,
    createdAt: nowMs,
  };
}

export function consumeOAuthCallback(
  params: URLSearchParams,
  storage: StorageLike,
  nowMs: number = Date.now(),
): ValidatedOAuthCallback {
  const returnedError = params.get("error");
  const returnedState = params.get("state");
  const code = params.get("code");

  const storedState = storage.getItem(OAUTH_STATE_STORAGE_KEY);
  const storedRole = storage.getItem(OAUTH_ROLE_STORAGE_KEY);
  const storedVerifier = storage.getItem(OAUTH_PKCE_VERIFIER_KEY);
  const storedCreatedAtRaw = storage.getItem(OAUTH_CREATED_AT_KEY);

  // Always clear stored state and role regardless of pass or failure (single-use enforcement).
  clearStoredOAuthAttempt(storage);

  if (returnedError) {
    const desc = params.get("error_description");
    throw new OAuthStateValidationError(
      desc ? `Google sign-in failed: ${desc}` : `Google sign-in was cancelled or denied (${returnedError}).`,
    );
  }

  if (!code || !code.trim()) {
    throw new OAuthStateValidationError("Google OAuth callback did not include an authorization code.");
  }

  if (!returnedState || !returnedState.trim()) {
    throw new OAuthStateValidationError("Google OAuth callback is missing the required state parameter.");
  }

  if (consumedStates.has(returnedState)) {
    throw new OAuthStateValidationError("This Google OAuth callback has already been processed. Please sign in again.");
  }

  if (!storedState || !storedRole || !storedCreatedAtRaw || !storedVerifier || !storedVerifier.trim()) {
    throw new OAuthStateValidationError(
      "No active Google sign-in attempt was found for this browser session. Please retry sign-in.",
    );
  }

  const codeVerifier = storedVerifier.trim();
  if (!isValidPkceCodeVerifier(codeVerifier)) {
    throw new OAuthStateValidationError("Stored PKCE verifier for this OAuth session is invalid.");
  }

  const createdAt = Number(storedCreatedAtRaw);
  if (!Number.isFinite(createdAt) || nowMs - createdAt > OAUTH_STATE_TTL_MS || createdAt - nowMs > 60_000) {
    throw new OAuthStateValidationError("Google sign-in attempt expired before completion. Please try again.");
  }

  if (!constantTimeEquals(returnedState, storedState)) {
    throw new OAuthStateValidationError(
      "Google OAuth state mismatch detected. Sign-in rejected for your security.",
    );
  }

  if (!ALLOWED_ROLES.has(storedRole as UserRoleType)) {
    throw new OAuthStateValidationError("Stored stakeholder role for this OAuth session is invalid.");
  }

  consumedStates.add(returnedState);

  return {
    code: code.trim(),
    state: returnedState,
    role: storedRole as UserRoleType,
    codeVerifier,
  };
}
