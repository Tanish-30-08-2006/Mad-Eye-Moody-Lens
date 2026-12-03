import { API_BASE, ApiError } from "./client";

export type UserRoleType = "public" | "journalist" | "enterprise_admin" | "govt_officer";
export type SubscriptionTierType = "community" | "journalist_pro" | "enterprise_suite" | "sovereign_govtech";
export type RoleStatusType = "active" | "pending_approval" | "rejected";

export interface UserProfile {
  user_id?: string | null;
  email: string;
  role: UserRoleType;
  role_status?: RoleStatusType;
  requested_role?: UserRoleType | null;
  org_name?: string | null;
  subscription_tier: SubscriptionTierType;
  permissions: string[];
  is_anonymous: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile;
}

export interface DemoAccountInfo {
  stakeholder_name: string;
  role: UserRoleType;
  tier: SubscriptionTierType;
  email: string;
  password: string;
  description: string;
  unlocked_features: string[];
}

export interface OAuthProviderInfo {
  provider_id: string;
  name: string;
  auth_url: string;
  enabled: boolean;
  client_id?: string | null;
}

export async function fetchOAuthProviders(): Promise<OAuthProviderInfo[]> {
  const res = await fetch(`${API_BASE}/api/v1/auth/oauth/providers`);
  if (!res.ok) throw new ApiError("Failed to fetch OAuth providers", res.status);
  return res.json();
}

export async function fetchDemoAccounts(): Promise<DemoAccountInfo[]> {
  const res = await fetch(`${API_BASE}/api/v1/auth/demo-accounts`);
  if (!res.ok) throw new ApiError("Failed to fetch demo accounts", res.status);
  return res.json();
}

export async function fetchMe(token?: string | null): Promise<UserProfile> {
  const headers: HeadersInit = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}/api/v1/auth/me`, { headers });
  if (!res.ok) throw new ApiError("Failed to fetch profile", res.status);
  return res.json();
}

export async function loginUser(email: string, password: string): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || data.detail || "Authentication failed", res.status);
  }
  return res.json();
}

export async function oauthLogin(provider: string, code: string, role?: UserRoleType): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}/api/v1/auth/oauth/callback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, code, role }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || data.detail || "OAuth failed", res.status);
  }
  return res.json();
}

export async function exchangeGoogleCode(
  code: string,
  redirectUri: string,
  role: UserRoleType = "public",
  codeVerifier?: string | null
): Promise<TokenResponse> {
  const payload: Record<string, string> = {
    code,
    redirect_uri: redirectUri,
    role,
  };
  if (codeVerifier) {
    payload.code_verifier = codeVerifier;
  }
  const res = await fetch(`${API_BASE}/api/v1/auth/oauth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || data.detail || "Google authentication failed", res.status);
  }
  return res.json();
}

export async function refreshAuthSession(refreshToken: string): Promise<TokenResponse> {
  const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || data.detail || "Session refresh failed", res.status);
  }
  return res.json();
}

export async function logoutUser(
  token: string,
  refreshToken?: string | null
): Promise<{ status: string; message: string }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  let body: string | undefined;
  if (refreshToken) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ refresh_token: refreshToken });
  }
  const res = await fetch(`${API_BASE}/api/v1/auth/logout`, {
    method: "POST",
    headers,
    body,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || data.detail || "Logout failed", res.status);
  }
  return res.json();
}
