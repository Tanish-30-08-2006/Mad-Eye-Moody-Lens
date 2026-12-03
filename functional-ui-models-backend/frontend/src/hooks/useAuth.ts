import { useCallback, useEffect, useRef, useState } from "react";
import {
  DemoAccountInfo,
  exchangeGoogleCode,
  fetchDemoAccounts,
  fetchMe,
  fetchOAuthProviders,
  loginUser,
  logoutUser,
  refreshAuthSession,
  UserProfile,
  UserRoleType,
} from "../api/auth";
import {
  clearSessionTokens,
  computeRefreshDelayMs,
  getSessionGeneration,
  getStoredAccessToken,
  getStoredRefreshToken,
  isCredentialRejectionError,
  refreshSessionSingleFlightWithStatus,
  storeSessionTokens,
} from "../utils/sessionRefresh";

const DEFAULT_ANONYMOUS_USER: UserProfile = {
  email: "anonymous@moodylens.local",
  role: "public",
  role_status: "active",
  requested_role: null,
  org_name: "General Public",
  subscription_tier: "community",
  permissions: ["analyze:basic", "compare:duplicate", "read:verdict"],
  is_anonymous: true,
};

function getLocalStorageSafe() {
  return typeof localStorage !== "undefined" ? localStorage : null;
}

function getSessionStorageSafe() {
  return typeof sessionStorage !== "undefined" ? sessionStorage : null;
}

export function useAuth() {
  const [token, setToken] = useState<string | null>(() => getStoredAccessToken(getLocalStorageSafe()));
  const [user, setUser] = useState<UserProfile>(DEFAULT_ANONYMOUS_USER);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountInfo[]>([]);
  const [googleClientId, setGoogleClientId] = useState<string | null>(
    () => (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim() || null
  );
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const transientRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelTransientRetryTimer = useCallback(() => {
    if (transientRetryTimerRef.current !== null) {
      globalThis.clearTimeout(transientRetryTimerRef.current);
      transientRetryTimerRef.current = null;
    }
  }, []);

  const clearClientSession = useCallback(() => {
    cancelTransientRetryTimer();
    clearSessionTokens(getLocalStorageSafe(), getSessionStorageSafe());
    setToken(null);
    setUser(DEFAULT_ANONYMOUS_USER);
  }, [cancelTransientRetryTimer]);

  const attemptRefresh = useCallback(async (): Promise<boolean> => {
    cancelTransientRetryTimer();
    const attemptGen = getSessionGeneration();
    const outcome = await refreshSessionSingleFlightWithStatus(
      refreshAuthSession,
      getLocalStorageSafe(),
      getSessionStorageSafe()
    );
    if (outcome.status === "refreshed") {
      // Only update React session state if logout/login did not supersede this attempt.
      if (getStoredAccessToken(getLocalStorageSafe()) === outcome.data.access_token) {
        setToken(outcome.data.access_token);
        setUser(outcome.data.user);
        setError(null);
      }
      return true;
    }
    if (outcome.status === "stale") {
      return false;
    }
    if (outcome.status === "transient") {
      if (!outcome.retriesExhausted && getSessionGeneration() === attemptGen) {
        transientRetryTimerRef.current = globalThis.setTimeout(() => {
          transientRetryTimerRef.current = null;
          if (getSessionGeneration() === attemptGen && getStoredRefreshToken(getSessionStorageSafe())) {
            void attemptRefresh();
          }
        }, outcome.retryAfterMs);
      }
      return false;
    }
    if (getSessionGeneration() === attemptGen) {
      clearClientSession();
    }
    return false;
  }, [cancelTransientRetryTimer, clearClientSession]);

  // Load demo accounts and OAuth provider metadata
  useEffect(() => {
    fetchDemoAccounts()
      .then(setDemoAccounts)
      .catch((err) => console.warn("Could not load demo accounts", err));
    fetchOAuthProviders()
      .then((providers) => {
        const google = providers.find((p) => p.provider_id === "google");
        if (google) {
          setGoogleOAuthEnabled(google.enabled);
          if (!import.meta.env.VITE_GOOGLE_CLIENT_ID && google.client_id) {
            setGoogleClientId(google.client_id);
          }
        }
      })
      .catch(() => {
        // Keep Vite env value if backend metadata endpoint is temporarily unreachable
      });
  }, []);

  // Sync user state with token (and recover once via single-flight refresh on 401/expired)
  useEffect(() => {
    let mounted = true;
    if (!token) {
      setUser(DEFAULT_ANONYMOUS_USER);
      return;
    }

    const startedGen = getSessionGeneration();
    setLoading(true);
    fetchMe(token)
      .then((profile) => {
        if (mounted && getSessionGeneration() === startedGen) {
          setUser(profile);
          setError(null);
        }
      })
      .catch(async (err: unknown) => {
        if (!mounted || getSessionGeneration() !== startedGen) return;
        if (isCredentialRejectionError(err)) {
          if (getStoredRefreshToken(getSessionStorageSafe())) {
            await attemptRefresh();
          } else {
            clearClientSession();
          }
        }
        // Transient network / 5xx error during /me: preserve existing session tokens cleanly.
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [token, attemptRefresh, clearClientSession]);

  // Schedule proactive single-flight background refresh ~60s before JWT expiry
  useEffect(() => {
    if (!token) return;
    if (!getStoredRefreshToken(getSessionStorageSafe())) return;
    const delayMs = computeRefreshDelayMs(token);
    if (delayMs === null) return;

    const timer = globalThis.setTimeout(() => {
      void attemptRefresh();
    }, delayMs);

    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [token, attemptRefresh]);

  useEffect(() => () => cancelTransientRetryTimer(), [cancelTransientRetryTimer]);

  const login = async (email: string, password: string) => {
    cancelTransientRetryTimer();
    setLoading(true);
    setError(null);
    try {
      const data = await loginUser(email, password);
      storeSessionTokens(
        data.access_token,
        data.refresh_token,
        getLocalStorageSafe(),
        getSessionStorageSafe()
      );
      setToken(data.access_token);
      setUser(data.user);
      return data.user;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Login failed";
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async (
    code: string,
    redirectUri: string,
    role: UserRoleType = "public",
    codeVerifier: string
  ) => {
    cancelTransientRetryTimer();
    setLoading(true);
    setError(null);
    try {
      const data = await exchangeGoogleCode(code, redirectUri, role, codeVerifier);
      storeSessionTokens(
        data.access_token,
        data.refresh_token,
        getLocalStorageSafe(),
        getSessionStorageSafe()
      );
      setToken(data.access_token);
      setUser(data.user);
      return data.user;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Google login failed";
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const switchDemoRole = async (role: UserRoleType) => {
    if (role === "public") {
      await logout();
      return;
    }
    const cred = demoAccounts.find((a) => a.role === role);
    if (!cred || !cred.password) return;
    await login(cred.email, cred.password);
  };

  const logout = async () => {
    const activeToken = token ?? getStoredAccessToken(getLocalStorageSafe());
    const refreshTok = getStoredRefreshToken(getSessionStorageSafe());
    clearClientSession();
    setError(null);
    if (activeToken) {
      try {
        await logoutUser(activeToken, refreshTok);
      } catch (err) {
        console.warn("Logout token revocation failed or server unreachable:", err);
      }
    }
  };

  return {
    token,
    user,
    demoAccounts,
    googleClientId,
    googleOAuthEnabled,
    loading,
    error,
    setError,
    login,
    loginWithGoogle,
    switchDemoRole,
    logout,
  };
}
