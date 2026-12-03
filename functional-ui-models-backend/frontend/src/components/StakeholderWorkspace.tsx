import { useState } from "react";
import { UserProfile } from "../api/auth";
import { LandmarkIcon, PenSearchIcon, ShieldIcon } from "./Icons";
import { Disclosure, Tag } from "./ui";

interface StakeholderWorkspaceProps {
  user: UserProfile;
  onOpenModal: () => void;
  onLogout: () => void;
}

export function StakeholderWorkspace({ user, onOpenModal, onLogout }: StakeholderWorkspaceProps) {
  const [warningSent, setWarningSent] = useState(false);
  const [caseDocketed, setCaseDocketed] = useState(false);

  const isPendingJournalist =
    !user.is_anonymous &&
    user.role === "public" &&
    user.role_status === "pending_approval" &&
    user.requested_role === "journalist";

  if (!user || user.is_anonymous || (user.role === "public" && !isPendingJournalist)) {
    return null;
  }

  const roleLabels: Record<string, { title: string; badge: string }> = {
    public: isPendingJournalist
      ? { title: "Journalist Verification Pending", badge: "Pending Approval · Community Tier" }
      : { title: "Guest", badge: "Public" },
    journalist: { title: "Journalist", badge: "Journalist Pro" },
    enterprise_admin: { title: "Social Media Platform", badge: "Enterprise Suite" },
    govt_officer: { title: "Government Official", badge: "Sovereign GovTech" },
  };

  const currentMeta = roleLabels[user.role] || roleLabels.public;

  const RoleIcon =
    user.role === "govt_officer"
      ? LandmarkIcon
      : user.role === "enterprise_admin"
        ? ShieldIcon
        : PenSearchIcon;

  return (
    <section className="stakeholder-workspace" aria-label="Stakeholder Workspace Context">
      <div className="container">
        <div className="stakeholder-workspace__bar">
          <div className="stakeholder-workspace__identity">
            <RoleIcon width={18} height={18} />
            <Tag accent>{currentMeta.badge}</Tag>
            <div className="stakeholder-workspace__details">
              <span className="stakeholder-workspace__role">{currentMeta.title}</span>
              <span className="stakeholder-workspace__email">
                <strong>{user.email}</strong> · Org: {user.org_name || "N/A"} · Tier:{" "}
                <span className="mono">{user.subscription_tier.replace("_", " ").toUpperCase()}</span>
              </span>
            </div>
          </div>

          <div className="stakeholder-workspace__actions">
            <button
              type="button"
              className="mml-btn mml-btn--secondary mml-btn--sm"
              onClick={onOpenModal}
              title="Change active stakeholder persona or login"
            >
              Switch role
            </button>
            {!user.is_anonymous && (
              <button
                type="button"
                className="mml-btn mml-btn--ghost mml-btn--sm"
                onClick={onLogout}
                title="Reset to anonymous Guest session"
              >
                Sign out
              </button>
            )}
          </div>
        </div>

        {user.role === "enterprise_admin" && (
          <div className="stakeholder-feature-panel">
            <Disclosure box summary="Enterprise Moderation Toolbar" meta="Telemetry active">
              <div className="stakeholder-feature-panel__body">
                <div className="telemetry-card">
                  <span className="telemetry-label">Account handle</span>
                  <span className="telemetry-val mono">@impostor_deepfake_99</span>
                  <span className="telemetry-label">Origin post</span>
                  <span className="telemetry-val">Instagram Reels / Post #882194</span>
                  <span className="telemetry-label">Reference ID</span>
                  <span className="telemetry-val mono">usr_meta_9829410_f9</span>
                </div>
                <div className="telemetry-actions">
                  <button
                    type="button"
                    className="mml-btn mml-btn--primary mml-btn--sm"
                    onClick={() => setWarningSent(true)}
                    disabled={warningSent}
                  >
                    {warningSent ? "Warning dispatched" : "Dispatch warning and escalate"}
                  </button>
                  {warningSent && (
                    <span className="note">Notice logged in platform moderation queue.</span>
                  )}
                </div>
              </div>
            </Disclosure>
          </div>
        )}

        {user.role === "govt_officer" && (
          <div className="stakeholder-feature-panel">
            <Disclosure box summary="Sovereign Case Docket" meta="CERT-In Clearance">
              <div className="stakeholder-feature-panel__body">
                <div className="telemetry-card">
                  <span className="telemetry-label">Statutory tag</span>
                  <span className="telemetry-val">Section 66D IT Act &amp; BNS 2023</span>
                  <span className="telemetry-label">Case docket</span>
                  <span className="telemetry-val mono">DEFAM-IN-2026-90412</span>
                  <span className="telemetry-label">Scope</span>
                  <span className="telemetry-val">Official verification docket</span>
                </div>
                <div className="telemetry-actions">
                  <button
                    type="button"
                    className="mml-btn mml-btn--primary mml-btn--sm"
                    onClick={() => setCaseDocketed(true)}
                    disabled={caseDocketed}
                  >
                    {caseDocketed ? "Case docketed" : "Register case docket"}
                  </button>
                  {caseDocketed && (
                    <span className="note">Case docket recorded in active session.</span>
                  )}
                </div>
              </div>
            </Disclosure>
          </div>
        )}

        {user.role === "journalist" && (
          <div className="stakeholder-feature-panel">
            <Disclosure box summary="Editorial Review Workspace" meta="Journalist Pro">
              <p className="stakeholder-feature-panel__note">
                <strong>Grad-CAM overlays</strong> and local PDF dossier exports are active alongside the Analyser
                and Duplicate Detector below.
              </p>
            </Disclosure>
          </div>
        )}

        {isPendingJournalist && (
          <div className="stakeholder-feature-panel">
            <div className="mml-alert mml-alert--warning" role="status">
              <strong>Journalist verification pending:</strong> Your account is signed in with{" "}
              <strong>Public Community</strong> permissions until an administrator approves Journalist Pro access.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
