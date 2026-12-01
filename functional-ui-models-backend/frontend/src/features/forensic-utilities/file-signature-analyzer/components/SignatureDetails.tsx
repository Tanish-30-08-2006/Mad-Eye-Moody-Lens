/**
 * Binary signature evidence, byte-offset metadata, lightweight structural checks,
 * and optional Hex Viewer handoff control.
 */

import { Disclosure } from "../../../../components/ui";
import type {
  FileSignatureAnalysisResult,
  HexViewerNavigationRequest,
  StructuralSeverity,
} from "../types/signature.types";
import { buildHexViewerNavigationRequest } from "../services/signature-detection.service";

interface SignatureDetailsProps {
  file: File;
  result: FileSignatureAnalysisResult;
  onOpenInHexViewer?: (request: HexViewerNavigationRequest) => void;
}

function findingItemClass(severity: StructuralSeverity): string {
  switch (severity) {
    case "pass":
      return "sig-finding-item sig-finding-item--pass";
    case "warning":
      return "sig-finding-item sig-finding-item--warning";
    case "error":
      return "sig-finding-item sig-finding-item--error";
    default:
      return "sig-finding-item sig-finding-item--info";
  }
}

export function SignatureDetails({ file, result, onOpenInHexViewer }: SignatureDetailsProps) {
  const hexRequest = buildHexViewerNavigationRequest(file, result);

  return (
    <section className="sig-card" aria-labelledby="sig-evidence-heading">
      <div className="sig-card-header">
        <div>
          <h2 id="sig-evidence-heading" className="sig-card-title">
            Signature Evidence &amp; Lightweight Structural Checks
          </h2>
          <p className="sig-card-subtitle">
            Magic-byte identification and header boundary checks (distinct from full format validation).
          </p>
        </div>

        {onOpenInHexViewer && hexRequest && (
          <button
            type="button"
            className="sig-btn-secondary"
            onClick={() =>
              onOpenInHexViewer({
                ...hexRequest,
                signatureHex: result.signatureHex,
                evidenceBasis: result.evidenceBasis,
                status: result.status,
              })
            }
          >
            Open in Hex Viewer
          </button>
        )}
      </div>

      <div className="sig-identity-grid" style={{ marginBottom: "16px", marginTop: 0 }}>
        <div className="sig-metric-box">
          <span className="sig-metric-label">Matched Signature</span>
          <span className="sig-metric-value sig-mono">{result.signatureHex}</span>
        </div>

        <div className="sig-metric-box">
          <span className="sig-metric-label">Signature Offset</span>
          <span className="sig-metric-value sig-mono">
            {result.signatureOffset !== null
              ? `${result.signatureOffset} (0x${result.signatureOffset.toString(16).toUpperCase()})`
              : "N/A"}
          </span>
          <span className="sig-metric-sub">
            Length: {result.signatureLength} byte(s)
          </span>
        </div>

        {result.containerCandidates.length > 0 && (
          <div className="sig-metric-box">
            <span className="sig-metric-label">Possible Container Subtypes</span>
            <span className="sig-metric-value">{result.containerCandidates.join(", ")}</span>
          </div>
        )}
      </div>

      <div className="sig-hex-box" aria-label="Observed bytes at signature offset">
        <div>
          <strong>Observed Bytes @ Offset {result.signatureOffset ?? 0}:</strong>{" "}
          {result.observedHeaderHex || "(empty)"}
        </div>
      </div>

      <Disclosure
        box
        summary="Lightweight structural checks"
        meta={result.structuralFindings.length > 0 ? `${result.structuralFindings.length} checks` : "None"}
        defaultOpen={result.structuralFindings.some((f) => f.severity === "error" || f.severity === "warning")}
      >
        {result.structuralFindings.length > 0 ? (
          <ul className="sig-findings-list">
            {result.structuralFindings.map((finding) => (
              <li key={`${finding.check}:${finding.detail}`} className={findingItemClass(finding.severity)}>
                <strong>{finding.check}</strong>
                <span>{finding.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="sig-card-subtitle">
            No format-specific structural markers were extracted beyond the header signature inspection.
          </p>
        )}
      </Disclosure>
    </section>
  );
}
