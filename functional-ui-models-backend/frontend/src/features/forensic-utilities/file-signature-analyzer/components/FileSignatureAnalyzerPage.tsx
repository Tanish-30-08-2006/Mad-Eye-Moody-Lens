/**
 * Main page container for the File Signature Analyzer forensic utility.
 */

import { useRef, useState } from "react";
import type { AppView } from "../../../../utils/app-navigation";
import { buildUrlForView } from "../../../../utils/app-navigation";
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

const SIGNATURE_NAV_LINKS: ReadonlyArray<{ view: AppView; href: string; label: string }> = [
  { view: "main", href: "#analyse", label: "← Back to Deepfake Analyser" },
  { view: "duplicate", href: "#duplicate-detection", label: "Duplicate Image Detector" },
  { view: "sha256", href: "#sha256-generator", label: "SHA-256 Generator" },
  { view: "exif", href: "#exif-viewer", label: "Image Metadata & EXIF Viewer" },
  { view: "hex", href: "#hex-viewer", label: "Hex Viewer" },
];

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
    <div className="sig-page" id="file-signature-analyzer">
      <div className="sig-container">
        <nav className="sig-nav-bar" aria-label="Forensic utilities navigation">
          {SIGNATURE_NAV_LINKS.map((item) => (
            <a
              key={item.view}
              href={item.href}
              className="sig-nav-link"
              onClick={(e) => {
                e.preventDefault();
                if (onNavigate) {
                  onNavigate(item.view);
                } else {
                  window.history.pushState({ view: item.view }, "", buildUrlForView(item.view, window.location));
                  window.dispatchEvent(new PopStateEvent("popstate"));
                }
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <header className="sig-header">
          <div className="sig-tag">Forensic Utilities · Binary Signature Inspection</div>
          <h1 className="sig-title">File Signature Analyzer</h1>
          <p className="sig-desc">
            Inspect raw magic-byte headers to identify the actual binary file format, validate lightweight container
            markers, and detect mismatches against filename extensions or browser-reported MIME types.
          </p>

          <div className="sig-privacy-notice" role="note">
            <span aria-hidden="true">🛡️</span>
            <div>
              <strong>100% Client-Side Inspection:</strong> Header slices are read locally inside your browser using{" "}
              <span className="sig-mono">File.slice()</span> and <span className="sig-mono">DataView</span>. No files
              or filenames are uploaded or stored on any server. Format mismatches indicate structural inconsistency,
              not malware classification.
            </div>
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
