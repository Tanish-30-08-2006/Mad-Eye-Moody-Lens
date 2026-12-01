/**
 * Three-way comparison table between filename extension, browser-reported MIME type,
 * and detected binary signature.
 */

import { VerdictBadge, type VerdictBand } from "../../../../components/ui";
import type { ComparisonAlignment, FileSignatureAnalysisResult } from "../types/signature.types";

interface ExtensionComparisonProps {
  result: FileSignatureAnalysisResult;
}

function alignmentBand(alignment: ComparisonAlignment): VerdictBand {
  switch (alignment) {
    case "Match":
      return "likely_real";
    case "Mismatch":
      return "likely_fake";
    case "Compatible Container":
      return "uncertain";
    default:
      return "neutral";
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
            Cross-checks filename metadata against observed binary header evidence.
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
                <VerdictBadge band={alignmentBand(comparison.extensionStatus)} label={comparison.extensionStatus} />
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
                <VerdictBadge band={alignmentBand(comparison.mimeStatus)} label={comparison.mimeStatus} />
              </td>
              <td>{comparison.mimeDetail}</td>
            </tr>
            <tr>
              <td>
                <strong>3. Detected Binary Signature</strong>
              </td>
              <td className="sig-mono">{comparison.signatureSummary}</td>
              <td>
                <VerdictBadge band="neutral" label={result.evidenceLevel} />
              </td>
              <td>{result.evidenceBasis}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="sig-explanation-box" role="note">
        <strong>
          {comparison.extensionStatus === "Mismatch" || comparison.mimeStatus === "Mismatch"
            ? "Potential format mismatch: "
            : "Assessment summary: "}
        </strong>
        {comparison.explanation}
      </div>
    </section>
  );
}
