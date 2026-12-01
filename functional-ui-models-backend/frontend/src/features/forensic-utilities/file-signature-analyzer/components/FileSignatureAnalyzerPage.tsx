/**
 * Main page container for the File Signature Analyzer forensic utility.
 */

import { useRef, useState } from "react";
import { LockIcon } from "../../../../components/Icons";
import { ToolSubnav } from "../../../../components/ui";
import type { AppView } from "../../../../utils/app-navigation";
import type {
  FileSignatureAnalysisResult,
  HexViewerNavigationRequest,
} from "../types/signature.types";
import { analyzeFileSignature } from "../services/signature-detection.service";
import { AnalysisEmptyState } from "./AnalysisEmptyState";
import { AnalysisErrorState } from "./AnalysisErrorState";
import { ExtensionComparison } from "./ExtensionComparison";
import { FileIdentityCard } from "./FileIdentityCard";
import { FileUpload } from "./FileUpload";
import { SignatureDetails } from "./SignatureDetails";
import { SignatureWarnings } from "./SignatureWarnings";
import "../FileSignatureAnalyzer.css";

export interface FileSignatureAnalyzerPageProps {
  onNavigate?: (view: AppView) => void;
  onOpenInHexViewer?: (request: HexViewerNavigationRequest) => void;
}

export function FileSignatureAnalyzerPage({
  onNavigate,
  onOpenInHexViewer,
}: FileSignatureAnalyzerPageProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [result, setResult] = useState<FileSignatureAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  // Sequence counter discards stale async completions when user picks/clears another file rapidly
  const requestSeqRef = useRef(0);

  const handleFileSelected = async (file: File) => {
    const seq = ++requestSeqRef.current;
    setSelectedFile(file);
    setError(null);
    setResult(null);
    setIsAnalyzing(true);

    try {
      const analysis = await analyzeFileSignature(file);
      if (seq !== requestSeqRef.current) return;
      setResult(analysis);
    } catch (err: unknown) {
      if (seq !== requestSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Could not inspect the selected file.");
    } finally {
      if (seq === requestSeqRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleReset = () => {
    requestSeqRef.current++;
    setSelectedFile(null);
    setResult(null);
    setError(null);
    setIsAnalyzing(false);
  };

  return (
    <div className="utility-page sig-page" id="file-signature-analyzer">
      <div className="container sig-container">
        <ToolSubnav current="signature" onNavigate={onNavigate} />

        <header className="utility-header">
          <p className="mml-eyebrow">Forensic Utilities · Binary Signature Inspection</p>
          <h1 className="mml-heading-utility">File Signature Analyzer.</h1>
          <p className="mml-lede">
            Inspect magic-byte headers to identify actual formats and flag extension or MIME mismatches.
          </p>

          <div className="utility-privacy" role="note">
            <LockIcon width={16} height={16} />
            <span>
              <strong>Runs entirely in your browser.</strong> Header slices stay on this device;{" "}
              <strong>mismatches flag structural inconsistency, not malware.</strong>
            </span>
          </div>
        </header>

        <FileUpload
          onFileSelected={handleFileSelected}
          disabled={isAnalyzing}
          selectedFileName={selectedFile?.name ?? null}
          onReset={handleReset}
        />

        {error && <AnalysisErrorState error={error} onClear={handleReset} />}

        {isAnalyzing && (
          <div className="sig-empty-state" role="status" aria-live="polite">
            <h3 className="sig-empty-title">Inspecting binary header…</h3>
            <p className="sig-empty-desc">Reading magic bytes and checking structural markers locally.</p>
          </div>
        )}

        {!isAnalyzing && !error && !result && <AnalysisEmptyState />}

        {!isAnalyzing && result && selectedFile && (
          <div className="sig-results-stack">
            <FileIdentityCard result={result} />
            <ExtensionComparison result={result} />
            <SignatureDetails
              file={selectedFile}
              result={result}
              onOpenInHexViewer={onOpenInHexViewer}
            />
            <SignatureWarnings warnings={result.warnings} limitations={result.limitations} />
          </div>
        )}
      </div>
    </div>
  );
}
