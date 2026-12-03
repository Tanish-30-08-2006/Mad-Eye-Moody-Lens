import { useState } from "react";
import { LockIcon } from "../../../../components/Icons";
import { Tabs } from "../../../../components/ui";
import { CompareTab } from "./CompareTab";
import { GenerateTab } from "./GenerateTab";
import { ManifestTab } from "./ManifestTab";
import "../Sha256Page.css";

interface Sha256PageProps {
  onNavigateHome?: () => void;
  onNavigateDuplicate?: () => void;
  onNavigateExif?: () => void;
}

export function Sha256Page(_props: Sha256PageProps) {
  const [activeTab, setActiveTab] = useState<"generate" | "compare" | "manifest">("generate");

  return (
    <div className="sha256-page" id="sha256-generator">
      <div className="sha256-container">
        <header className="utility-header">
          <p className="mml-eyebrow">Forensic Utilities · Cryptographic Integrity</p>
          <h1 className="mml-heading-utility">SHA-256 Generator &amp; Comparator.</h1>
          <p className="mml-lede">
            Compute, compare, and verify SHA-256 digests directly in your browser.
          </p>
          <div className="utility-privacy" role="note">
            <LockIcon width={16} height={16} />
            <span>
              <strong>Runs entirely in your browser.</strong> Uses Web Crypto locally;{" "}
              <strong>your files never leave this device.</strong>
            </span>
          </div>
        </header>

        <Tabs
          ariaLabel="SHA-256 tool modes"
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            { id: "generate", label: "Generate" },
            { id: "compare", label: "Compare" },
            { id: "manifest", label: "Manifest" },
          ]}
        />

        <div>
          {activeTab === "generate" && <GenerateTab />}
          {activeTab === "compare" && <CompareTab />}
          {activeTab === "manifest" && <ManifestTab />}
        </div>
      </div>
    </div>
  );
}
