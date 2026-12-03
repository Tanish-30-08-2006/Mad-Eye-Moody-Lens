import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../src/App";
import { StakeholderModal } from "../src/components/StakeholderModal";
import { StakeholderWorkspace } from "../src/components/StakeholderWorkspace";
import type { ModelInfo } from "../src/api/client";
import {
  OAUTH_PKCE_VERIFIER_KEY,
  OAUTH_ROLE_STORAGE_KEY,
  OAUTH_STATE_STORAGE_KEY,
  prepareOAuthAttempt,
  resetConsumedOAuthStatesForTest,
} from "../src/utils/oauthState";
import {
  ACCESS_TOKEN_STORAGE_KEY,
  REFRESH_TOKEN_STORAGE_KEY,
  resetRefreshStateForTest,
} from "../src/utils/sessionRefresh";

const MOCK_MODELS: ModelInfo[] = [
  { key: "image", name: "Organika/sdxl-detector", media_type: "image", loaded: true },
  { key: "face", name: "Xicor9/efficientnet-b0-ffpp-c23", media_type: "face", loaded: true },
  { key: "audio", name: "MelodyMachine/Deepfake-audio-detection-V2", media_type: "audio", loaded: true },
  { key: "video", name: "Xicor9/efficientnet-b0-ffpp-c23", media_type: "video", loaded: true },
];

describe("Google OAuth UI security & callback validation", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetConsumedOAuthStatesForTest();
    resetRefreshStateForTest();
    window.history.replaceState({}, "", "/");

    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock-preview"),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      }
    );

    if (typeof HTMLDialogElement !== "undefined") {
      HTMLDialogElement.prototype.showModal = function showModalMock() {
        this.open = true;
      };
      HTMLDialogElement.prototype.close = function closeMock() {
        this.open = false;
      };
    }
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("blocks Google Sign-In with a clear error when OAuth client ID is unconfigured", async () => {
    render(
      <StakeholderModal
        isOpen={true}
        onClose={() => {}}
        currentUser={{
          email: "anonymous@moodylens.local",
          role: "public",
          subscription_tier: "community",
          permissions: [],
          is_anonymous: true,
        }}
        demoAccounts={[]}
        googleClientId={null}
        googleOAuthEnabled={false}
        onSwitchDemoRole={async () => {}}
        onLogin={async () => {}}
        onLogout={() => {}}
      />
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Select role" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));

    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/Google Sign-In is not configured/i)
    );
  });

  it("rejects OAuth callback with missing/mismatched state without calling backend token exchange", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    await prepareOAuthAttempt("public", sessionStorage);
    window.history.replaceState({}, "", "/oauth/callback?code=4/fake&state=wrong-tampered-state");

    render(<App />);

    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(alerts.some((el) => /state mismatch/i.test(el.textContent || ""))).toBe(true);
    });

    // Ensure backend /oauth/google was NEVER invoked on mismatched state
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/api/v1/auth/oauth/google"))).toBe(false);
    expect(sessionStorage.getItem(OAUTH_STATE_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(OAUTH_ROLE_STORAGE_KEY)).toBeNull();
    expect(sessionStorage.getItem(OAUTH_PKCE_VERIFIER_KEY)).toBeNull();
  });

  it("exchanges valid state + PKCE code_verifier and renders pending journalist banner", async () => {
    const attempt = await prepareOAuthAttempt("journalist", sessionStorage);
    window.history.replaceState({}, "", `/oauth/callback?code=4/valid-code&state=${encodeURIComponent(attempt.state)}`);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/oauth/google")) {
        return new Response(
          JSON.stringify({
            access_token: "jwt-access-token",
            refresh_token: "jwt-refresh-token",
            token_type: "bearer",
            expires_in: 900,
            user: {
              user_id: "usr-1",
              email: "reporter@press.org",
              role: "public",
              role_status: "pending_approval",
              requested_role: "journalist",
              org_name: "press.org",
              subscription_tier: "community",
              permissions: ["analyze:basic"],
              is_anonymous: false,
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return new Response(
          JSON.stringify({
            user_id: "usr-1",
            email: "reporter@press.org",
            role: "public",
            role_status: "pending_approval",
            requested_role: "journalist",
            org_name: "press.org",
            subscription_tier: "community",
            permissions: ["analyze:basic"],
            is_anonymous: false,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([u]) => String(u).includes("/api/v1/auth/oauth/google"));
      expect(call).toBeTruthy();
      const body = JSON.parse(String((call![1] as RequestInit).body));
      expect(body.code).toBe("4/valid-code");
      expect(body.role).toBe("journalist");
      expect(body.code_verifier).toBe(attempt.codeVerifier);
    });

    await waitFor(() =>
      expect(screen.getAllByText(/Journalist verification pending/i).length).toBeGreaterThanOrEqual(1)
    );
  });

  it("StakeholderWorkspace renders pending approval notice safely for pending journalist", () => {
    render(
      <StakeholderWorkspace
        user={{
          email: "pending@news.org",
          role: "public",
          role_status: "pending_approval",
          requested_role: "journalist",
          subscription_tier: "community",
          permissions: ["analyze:basic"],
          is_anonymous: false,
        }}
        onOpenModal={() => {}}
        onLogout={() => {}}
      />
    );
    expect(screen.getAllByText(/Journalist Verification Pending/i).length).toBe(2);
  });

  it("refreshes an expired access token once cleanly and revokes both tokens on logout", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "expired-jwt");
    sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, "valid-refresh-1");

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts") || url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        const authHdr = (init?.headers as Record<string, string>)?.Authorization || "";
        if (authHdr === "Bearer expired-jwt") {
          return new Response(JSON.stringify({ error: "Token has expired." }), { status: 401 });
        }
        return new Response(
          JSON.stringify({
            user_id: "usr-refreshed",
            email: "journo@press.org",
            role: "journalist",
            role_status: "active",
            org_name: "Press",
            subscription_tier: "journalist_pro",
            permissions: ["analyze:heatmap"],
            is_anonymous: false,
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/v1/auth/refresh")) {
        return new Response(
          JSON.stringify({
            access_token: "fresh-jwt-2",
            refresh_token: "rotated-refresh-2",
            token_type: "bearer",
            expires_in: 900,
            user: {
              user_id: "usr-refreshed",
              email: "journo@press.org",
              role: "journalist",
              role_status: "active",
              org_name: "Press",
              subscription_tier: "journalist_pro",
              permissions: ["analyze:heatmap"],
              is_anonymous: false,
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/v1/auth/logout")) {
        return new Response(JSON.stringify({ status: "logged_out" }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/journo@press\.org/i).length).toBeGreaterThanOrEqual(1);
      expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("fresh-jwt-2");
      expect(sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe("rotated-refresh-2");
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Sign out" })[0]);

    await waitFor(() => {
      const logoutCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/api/v1/auth/logout"));
      expect(logoutCall).toBeTruthy();
      expect((logoutCall![1] as RequestInit).body).toBe(
        JSON.stringify({ refresh_token: "rotated-refresh-2" })
      );
      expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
      expect(sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
    });
  });

  it("clears client session without retry loop when refresh fails on 401", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "expired-jwt");
    sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, "revoked-refresh");

    let refreshAttempts = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts") || url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return new Response(JSON.stringify({ error: "expired" }), { status: 401 });
      }
      if (url.endsWith("/api/v1/auth/refresh")) {
        refreshAttempts += 1;
        return new Response(JSON.stringify({ error: "Token revoked" }), { status: 401 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(refreshAttempts).toBe(1);
      expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
      expect(sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBeNull();
    });
  });

  it("retains client session tokens when refresh fails transiently (HTTP 503)", async () => {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, "expired-jwt");
    sessionStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, "valid-refresh-during-outage");

    let refreshAttempts = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts") || url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return new Response(JSON.stringify({ error: "expired" }), { status: 401 });
      }
      if (url.endsWith("/api/v1/auth/refresh")) {
        refreshAttempts += 1;
        return new Response(JSON.stringify({ error: "Service unavailable" }), { status: 503 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(refreshAttempts).toBe(1);
    });
    expect(localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)).toBe("expired-jwt");
    expect(sessionStorage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe("valid-refresh-during-outage");
  });

  it("rejects OAuth callback missing stored PKCE verifier without calling backend", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/auth/demo-accounts") || url.endsWith("/api/v1/auth/oauth/providers")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const attempt = await prepareOAuthAttempt("public", sessionStorage);
    sessionStorage.removeItem(OAUTH_PKCE_VERIFIER_KEY);
    window.history.replaceState({}, "", `/oauth/callback?code=4/valid-code&state=${encodeURIComponent(attempt.state)}`);

    render(<App />);

    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(alerts.length).toBeGreaterThanOrEqual(1);
    });
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("/api/v1/auth/oauth/google"))).toBe(false);
  });
});
