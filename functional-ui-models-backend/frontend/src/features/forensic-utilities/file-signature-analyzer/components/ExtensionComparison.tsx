/**
 * Three-way comparison table between filename extension, browser-reported MIME type,
 * and detected binary signature.
 */

import type { ComparisonAlignment, FileSignatureAnalysisResult } from "../types/signature.types";

interface ExtensionComparisonProps {
  result: FileSignatureAnalysisResult;
}

function alignmentBadgeClass(alignment: ComparisonAlignment): string {
  switch (alignment) {
    case "Match":
      return "sig-status-badge sig-status-badge--match";
    case "Mismatch":
      return "sig-status-badge sig-status-badge--mismatch";
    case "Compatible Container":
      return "sig-status-badge sig-status-badge--warn";
    default:
      return "sig-status-badge sig-status-badge--neutral";
  }
}

export function ExtensionComparison({ result }: ExtensionComparisonProps) {
  const { fileInfo, comparison } = result;

  return (
    <section className="sig-card" aria-labelledby="sig-comparison-heading">
      <div className="sig-card-header">
        <div>
          <h2 id="sig-comparison-heading" className="sig-card-title">
            Extension, MIME &amp; Binary Signature Comparison
          </h2>
          <p className="sig-card-subtitle">
            Cross-checks user-supplied filename metadata against actual binary header evidence.
          </p>
        </div>
      </div>

      <div className="sig-table-wrap">
        <table className="sig-table">
          <thead>
            <tr>
              <th scope="col">Signal Source</th>
              <th scope="col">Observed Value</th>
              <th scope="col">Assessment</th>
              <th scope="col">Forensic Note</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <strong>1. Filename Extension</strong>
              </td>
              <td className="sig-mono">
                {fileInfo.extension ? `.${fileInfo.extension}` : "(none)"}
              </td>
              <td>
                <span className={alignmentBadgeClass(comparison.extensionStatus)}>
                  {comparison.extensionStatus}
                </span>
              </td>
              <td>{comparison.extensionDetail}</td>
            </tr>
            <tr>
              <td>
                <strong>2. Browser-Reported MIME</strong>
              </td>
              <td className="sig-mono">
                {fileInfo.browserMimeType || "(not reported)"}
              </td>
              <td>
                <span className={alignmentBadgeClass(comparison.mimeStatus)}>
                  {comparison.mimeStatus}
                </span>
              </td>
              <td>{comparison.mimeDetail}</td>
            </tr>
            <tr>
              <td>
                <strong>3. Detected Binary Signature</strong>
              </td>
              <td className="sig-mono">{comparison.signatureSummary}</td>
              <td>
                <span className="sig-status-badge sig-status-badge--neutral">
                  {result.evidenceLevel}
                </span>
              </td>
              <td>{result.evidenceBasis}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="sig-explanation-box" role="note">
        <strong>Assessment Summary:</strong> {comparison.explanation}
      </div>
    </section>
  );
}
