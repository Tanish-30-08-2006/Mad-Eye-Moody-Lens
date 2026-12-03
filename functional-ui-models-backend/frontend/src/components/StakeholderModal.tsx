import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { DemoAccountInfo, UserProfile, UserRoleType } from "../api/auth";
import { prepareOAuthAttempt } from "../utils/oauthState";
import {
  ArrowLeftIcon,
  CloseIcon,
  LandmarkIcon,
  LockIcon,
  PenSearchIcon,
  ShieldIcon,
  UserIcon,
} from "./Icons";
import { Disclosure, Tag } from "./ui";

interface StakeholderModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  demoAccounts: DemoAccountInfo[];
  googleClientId?: string | null;
  googleOAuthEnabled?: boolean;
  authError?: string | null;
  onClearAuthError?: () => void;
  onSwitchDemoRole: (role: UserRoleType) => Promise<void>;
  onLogin: (email: string, password: string) => Promise<unknown>;
  onLogout: () => void;
}

interface AuthorityMeta {
  role: UserRoleType;
  title: string;
  badge: string;
  tier: string;
  icon: ReactNode;
  desc: string;
  highlights: string[];
  features: string[];
}

const AUTHORITIES: AuthorityMeta[] = [
  {
    role: "govt_officer",
    title: "Government Official",
    badge: "Sovereign GovTech",
    tier: "Tier 3 · Law Enforcement",
    icon: <LandmarkIcon width={18} height={18} />,
    desc: "Clearance for CERT-In, national security, and cyber-crime investigation teams.",
    highlights: ["Sovereign threat alerts", "Section 66D IT Act tagging"],
    features: [
      "Sovereign threat tracking and alerts",
      "National defamation case docket",
      "Section 66D IT Act statutory tagging",
      "Emergency Section 69A takedown notices",
    ],
  },
  {
    role: "enterprise_admin",
    title: "Social Media Platform",
    badge: "Enterprise Suite",
    tier: "Tier 2 · Platform B2B",
    icon: <ShieldIcon width={18} height={18} />,
    desc: "Trust and safety workspace for moderation queues and user compliance warnings.",
    highlights: ["Offending account telemetry", "Batch moderation queue"],
    features: [
      "Offending account telemetry extraction",
      "Single-action compliance warning dispatch",
      "Flagged content moderation queue",
      "Batch analysis workflow support",
    ],
  },
  {
    role: "journalist",
    title: "Investigative Journalist",
    badge: "Journalist Pro",
    tier: "Tier 1 · Media Licence",
    icon: <PenSearchIcon width={18} height={18} />,
    desc: "Editorial inspection workspace for fact-checking desks and source review.",
    highlights: ["Grad-CAM attention overlays", "PDF forensic report export"],
    features: [
      "Interactive Grad-CAM attention heatmap",
      "Tamper breakdown and overlay visibility",
      "PDF forensic audit report export",
      "Media signature and EXIF inspection",
    ],
  },
];

export function StakeholderModal({
  isOpen,
  onClose,
  currentUser,
  demoAccounts,
  googleClientId,
  googleOAuthEnabled = true,
  authError,
  onClearAuthError,
  onSwitchDemoRole,
  onLogin,
  onLogout,
}: StakeholderModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRoleType | null>(null);
  const [showManualLogin, setShowManualLogin] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      if (currentUser && currentUser.role !== "public") {
        setSelectedRole(currentUser.role);
      } else {
        setSelectedRole(null);
      }
      setShowManualLogin(false);
      setErrorMsg(null);
    } else if (!isOpen && dialog.open) {
      dialog.close();
      returnFocusRef.current?.focus();
    }
  }, [isOpen, currentUser]);

  const handleClose = () => {
    setErrorMsg(null);
    onClearAuthError?.();
    onClose();
    returnFocusRef.current?.focus();
  };

  const handleSelectAuthority = (role: UserRoleType) => {
    if (role === "public") {
      onLogout();
      handleClose();
      return;
    }
    setSelectedRole(role);
    setErrorMsg(null);
    onClearAuthError?.();
  };

  const resolvedGoogleClientId = (googleClientId || import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    onClearAuthError?.();
    try {
      if (!googleOAuthEnabled || !resolvedGoogleClientId) {
        setErrorMsg(
          "Google Sign-In is not configured on this deployment. Ask an administrator to configure Google OAuth credentials."
        );
        return;
      }
      const roleToUse = selectedRole || "public";
      const redirectUri = `${window.location.origin}/oauth/callback`;
      const attempt = await prepareOAuthAttempt(roleToUse, sessionStorage);

      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("client_id", resolvedGoogleClientId);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "openid email profile");
      authUrl.searchParams.set("prompt", "select_account");
      authUrl.searchParams.set("state", attempt.state);
      authUrl.searchParams.set("code_challenge", attempt.codeChallenge);
      authUrl.searchParams.set("code_challenge_method", "S256");

      window.location.href = authUrl.toString();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Unable to initiate Google sign-in.");
    } finally {
      setBusy(false);
    }
  };

  const handleQuickDemoSwitch = async (role: UserRoleType) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await onSwitchDemoRole(role);
      handleClose();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to switch persona");
    } finally {
      setBusy(false);
    }
  };

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      await onLogin(email, password);
      handleClose();
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Invalid credentials");
    } finally {
      setBusy(false);
    }
  };

  const activeAuthorityMeta = AUTHORITIES.find((a) => a.role === selectedRole);

  return (
    <dialog
      ref={dialogRef}
      className="stakeholder-dialog"
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleClose();
        }
      }}
      aria-labelledby="stakeholder-modal-title"
    >
      <div>
        <header className="modal-card__head">
          <div>
            <h2 id="stakeholder-modal-title" className="modal-card__title">
              {selectedRole ? `Sign in — ${activeAuthorityMeta?.title}` : "Choose workspace role"}
            </h2>
            <p className="note" style={{ marginTop: 4 }}>
              {selectedRole
                ? "Verify your identity to activate this role context."
                : "Select a stakeholder workspace, or continue browsing as Guest."}
            </p>
          </div>
          <button
            type="button"
            className="modal-card__close"
            onClick={handleClose}
            aria-label="Close dialog"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </header>

        <div className="modal-card__body">
          {(errorMsg || authError) && (
            <div className="mml-alert mml-alert--error" role="alert">
              {errorMsg || authError}
            </div>
          )}

          {!selectedRole ? (
            <>
              <div className="stakeholder-grid">
                {AUTHORITIES.map((auth) => {
                  const selected = currentUser.role === auth.role;
                  return (
                    <div
                      key={auth.role}
                      className={`stakeholder-card ${selected ? "stakeholder-card--selected" : ""}`}
                    >
                      <div className="stakeholder-card__top">
                        <div className="stakeholder-card__header">
                          <span className="stakeholder-card__tier">{auth.tier}</span>
                          {selected && <Tag accent>Active</Tag>}
                        </div>

                        <h3 className="stakeholder-card__name">
                          {auth.icon}
                          <span>{auth.title}</span>
                        </h3>

                        <p className="stakeholder-card__desc">{auth.desc}</p>

                        <ul className="stakeholder-card__features">
                          {auth.highlights.map((feat) => (
                            <li key={feat}>{feat}</li>
                          ))}
                        </ul>

                        {auth.role === "govt_officer" && (
                          <p className="stakeholder-card__restriction">
                            <strong>Restricted:</strong> requires <span className="mono">.gov.in</span>,{" "}
                            <span className="mono">.nic.in</span>, <span className="mono">.gov</span>, or{" "}
                            <span className="mono">.gov.uk</span> domain.
                          </p>
                        )}

                        <Disclosure
                          summary="Full capabilities"
                          meta={auth.badge}
                          className="stakeholder-card__details"
                        >
                          <ul className="stakeholder-card__features stakeholder-card__features--nested">
                            {auth.features.map((feat) => (
                              <li key={feat}>{feat}</li>
                            ))}
                          </ul>
                        </Disclosure>
                      </div>

                      <button
                        type="button"
                        className={`mml-btn ${selected ? "mml-btn--secondary" : "mml-btn--primary"} mml-btn--sm`}
                        style={{ width: "100%" }}
                        onClick={() => handleSelectAuthority(auth.role)}
                      >
                        {selected ? "Continue with role" : "Select role"}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="provider-bar">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <UserIcon width={16} height={16} />
                  <span style={{ fontSize: "0.875rem" }}>
                    <strong>Guest (Public)</strong> — standard checks and local forensic tools without sign-in.
                  </span>
                </div>
                <button
                  type="button"
                  className="mml-btn mml-btn--secondary mml-btn--sm"
                  onClick={() => {
                    if (currentUser.role !== "public") onLogout();
                    handleClose();
                  }}
                >
                  {currentUser.role === "public" ? "Continue as Guest" : "Switch to Guest"}
                </button>
              </div>
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="provider-bar">
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ color: "var(--blue)" }}>{activeAuthorityMeta?.icon}</span>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong>{activeAuthorityMeta?.title}</strong>
                      <Tag>{activeAuthorityMeta?.tier}</Tag>
                    </div>
                    <p className="note" style={{ fontSize: 13 }}>
                      {activeAuthorityMeta?.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="mml-btn mml-btn--ghost mml-btn--sm"
                  onClick={() => setSelectedRole(null)}
                >
                  <ArrowLeftIcon width={14} height={14} />
                  <span>Change role</span>
                </button>
              </div>

              <div className="mml-card" style={{ textAlign: "center", display: "grid", gap: 14, justifyItems: "center" }}>
                <span className="label">Federated Authentication</span>
                <h3 className="workflow-col__title">Sign in with Google as {activeAuthorityMeta?.title}</h3>
                <p className="note" style={{ maxWidth: "52ch" }}>
                  Opens Google&apos;s account chooser and starts your <strong>{activeAuthorityMeta?.badge}</strong>{" "}
                  session.
                </p>

                {selectedRole === "govt_officer" && (
                  <div className="mml-alert mml-alert--warning" style={{ textAlign: "left", maxWidth: "56ch", display: "flex", gap: 10 }}>
                    <LockIcon width={16} height={16} />
                    <span>
                      <strong>Institutional clearance required:</strong> Requires both an eligible official government
                      email domain and an explicit server-side authorization record.
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  className="mml-btn mml-btn--primary"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                >
                  {busy ? "Connecting to Google..." : `Sign in with Google`}
                </button>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                <button
                  type="button"
                  className="mml-btn mml-btn--ghost mml-btn--sm"
                  onClick={() => setShowManualLogin((v) => !v)}
                >
                  {showManualLogin ? "Hide credentials login" : "Sign in with email and password"}
                </button>

                {demoAccounts.some((d) => d.role === selectedRole && Boolean(d.password)) && (
                  <button
                    type="button"
                    className="mml-btn mml-btn--secondary mml-btn--sm"
                    onClick={() => handleQuickDemoSwitch(selectedRole)}
                    disabled={busy}
                  >
                    Switch to demo {activeAuthorityMeta?.title}
                  </button>
                )}
              </div>

              {showManualLogin && (
                <form onSubmit={handleManualLogin} className="mml-card" style={{ display: "grid", gap: 14 }}>
                  <div className="form-group">
                    <label className="label" htmlFor="stakeholder-email">
                      Email address
                    </label>
                    <input
                      id="stakeholder-email"
                      type="email"
                      required
                      placeholder="officer@cert-in.gov.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="form-input"
                    />
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="stakeholder-password">
                      Password
                    </label>
                    <input
                      id="stakeholder-password"
                      type="password"
                      required
                      placeholder="Enter password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="form-input"
                    />
                  </div>

                  <button type="submit" className="mml-btn mml-btn--primary" disabled={busy}>
                    {busy ? "Authenticating..." : "Sign in with credentials"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <footer className="modal-card__foot">
          <span className="label">
            Identity: <strong>{currentUser.email}</strong> (
            {currentUser.is_anonymous ? "Guest" : currentUser.subscription_tier.replace("_", " ")})
          </span>
          {currentUser.role !== "public" && (
            <button
              type="button"
              className="mml-btn mml-btn--ghost mml-btn--sm"
              style={{ marginLeft: "auto" }}
              onClick={() => {
                onLogout();
                setSelectedRole(null);
              }}
            >
              Sign out to Guest
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
