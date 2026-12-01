import { VerdictBadge } from "../../../../components/ui";
import { HashComparisonResult } from "../types/sha256.types";

interface ComparisonResultProps {
  result: HashComparisonResult | null;
}

export function ComparisonResult({ result }: ComparisonResultProps) {
  if (!result || result.type === "idle") return null;

  if (result.type === "invalid_hash") {
    return (
      <div className="sha256-compare-banner sha256-compare-banner--invalid" role="alert">
        <div>
          <VerdictBadge band="likely_fake" label="Invalid input" />
        </div>
        <div className="sha256-compare-banner__title">Invalid SHA-256 Input</div>
        <div className="sha256-compare-banner__desc">{result.message}</div>
      </div>
    );
  }

  if (result.isMatch) {
    return (
      <div className="sha256-compare-banner sha256-compare-banner--match">
        <div>
          <VerdictBadge band="likely_real" label="Match" />
        </div>
        <div className="sha256-compare-banner__title">Cryptographic Fingerprints Match</div>
        <div className="sha256-compare-banner__desc">
          <strong>Source bytes are identical.</strong> Both inputs resolve to the same 64-character SHA-256 digest.
        </div>
        <div className="sha256-compare-banner__code">
          <code>{result.hashA}</code>
        </div>
      </div>
    );
  }

  return (
    <div className="sha256-compare-banner sha256-compare-banner--mismatch">
      <div>
        <VerdictBadge band="uncertain" label="Mismatch" />
      </div>
      <div className="sha256-compare-banner__title">Fingerprints Differ</div>
      <div className="sha256-compare-banner__desc">
        <strong>Digests do not match.</strong> Any pixel or metadata edit alters the cryptographic hash completely.
      </div>
      <div className="sha256-compare-banner__diff-table">
        <div>
          <span className="sha256-compare-label">Hash A:</span>
          <code>{result.hashA}</code>
        </div>
        <div>
          <span className="sha256-compare-label">Hash B:</span>
          <code>{result.hashB}</code>
        </div>
      </div>
    </div>
  );
}
