/**
 * Summary card presenting uploaded file metadata, detected format identity, and match status.
 */

import type { FileSignatureAnalysisResult, SignatureStatus } from "../types/signature.types";

interface FileIdentityCardProps {
  result: FileSignatureAnalysisResult;
}

function statusBadgeClass(status: SignatureStatus): string {
  switch (status) {
    case "MATCH":
      return "sig-status-badge sig-status-badge--match";
    case "EXTENSION MISMATCH":
    case "MIME MISMATCH":
      return "sig-status-badge sig-status-badge--mismatch";
    case "POSSIBLE CONTAINER FORMAT":
    case "INSUFFICIENT DATA":
      return "sig-status-badge sig-status-badge--warn";
    default:
      return "sig-status-badge sig-status-badge--neutral";
  }
}

export function FileIdentityCard({ result }: FileIdentityCardProps) {
  const { fileInfo } = result;

  return (
    <section className="sig-card" aria-labelledby="sig-identity-heading">
      <div className="sig-card-header">
        <div>
          <h2 id="sig-identity-heading" className="sig-card-title">
            {result.detectedFormat}
          </h2>
          <p className="sig-card-subtitle">
            File: <span className="sig-mono">{fileInfo.sanitizedFileName}</span>
          </p>
        </div>
        <span className={statusBadgeClass(result.status)}>{result.status}</span>
      </div>

      <div className="sig-identity-grid">
        <div className="sig-metric-box">
          <span className="sig-metric-label">Likely Category</span>
          <span className="sig-metric-value">{result.category}</span>
          <span className="sig-metric-sub">
            {result.isContainerFormat ? "Shared container family" : "Direct format classification"}
          </span>
        </div>

        <div className="sig-metric-box">
          <span className="sig-metric-label">Common MIME Type</span>
          <span className="sig-metric-value sig-mono">
            {result.commonMimeTypes[0] ?? "Unclassified"}
          </span>
          <span className="sig-metric-sub">
            Browser reported: {fileInfo.browserMimeType || "Not reported"}
          </span>
        </div>

        <div className="sig-metric-box">
          <span className="sig-metric-label">Typical Extensions</span>
          <span className="sig-metric-value sig-mono">
            {result.typicalExtensions.length > 0
              ? result.typicalExtensions.map((ext) => `.${ext}`).join(", ")
              : "None"}
          </span>
          <span className="sig-metric-sub">
            Filename ext: {fileInfo.extension ? `.${fileInfo.extension}` : "None"}
          </span>
        </div>

        <div className="sig-metric-box">
          <span className="sig-metric-label">File Size &amp; Sample</span>
          <span className="sig-metric-value">{fileInfo.formattedSize}</span>
          <span className="sig-metric-sub">
            {fileInfo.fileSize.toLocaleString()} bytes ({result.bytesInspected.toLocaleString()} bytes read)
          </span>
        </div>

        <div className="sig-metric-box">
          <span className="sig-metric-label">Evidence Level</span>
          <span className="sig-metric-value">{result.evidenceLevel}</span>
          <span className="sig-metric-sub">{result.evidenceBasis}</span>
        </div>
      </div>
    </section>
  );
}
