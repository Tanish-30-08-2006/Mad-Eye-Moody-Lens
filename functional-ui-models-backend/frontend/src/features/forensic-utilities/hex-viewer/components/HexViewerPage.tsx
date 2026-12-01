/**
 * Main container component for the Hexadecimal File Viewer forensic utility.
 */

import { useEffect } from "react";
import type { HexViewerLaunchContext } from "../types/hex-viewer.types";
import { useHexViewer } from "../hooks/useHexViewer";
import { formatOffsetHex } from "../utils/hex-format";
import { HexEmptyState } from "./HexEmptyState";
import { HexErrorState } from "./HexErrorState";
import { HexFileUpload } from "./HexFileUpload";
import { HexGrid } from "./HexGrid";
import { HexNavigation } from "./HexNavigation";
import { HexSearch } from "./HexSearch";
import { HexSelectionDetails } from "./HexSelectionDetails";
import { HexViewerToolbar } from "./HexViewerToolbar";
import "../HexViewer.css";

export interface HexViewerPageProps {
  launchContext?: HexViewerLaunchContext | null;
  onNavigateHome?: () => void;
  onNavigateDuplicate?: () => void;
  onNavigateSha256?: () => void;
  onNavigateExif?: () => void;
  onNavigateSignature?: () => void;
}

function navigateViaHash(hash: string, path: string, handler?: () => void) {
  if (handler) {
    handler();
    return;
  }
  window.location.hash = hash;
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function HexViewerPage({
  launchContext = null,
  onNavigateHome,
  onNavigateDuplicate,
  onNavigateSha256,
  onNavigateExif,
  onNavigateSignature,
}: HexViewerPageProps) {
  const viewer = useHexViewer();
  const { loadFile } = viewer;

  // Apply external handoff when opened from File Signature Analyzer
  useEffect(() => {
    if (launchContext?.file) {
      void loadFile(launchContext.file, launchContext.signatureHighlight);
    }
  }, [launchContext, loadFile]);

  const handleKeyNavigateByte = (targetOffset: number, extend: boolean) => {
    if (!viewer.file || viewer.file.size === 0) return;
    if (targetOffset < 0 || targetOffset >= viewer.file.size) return;
    if (
      targetOffset < viewer.windowOffset ||
      targetOffset >= viewer.windowOffset + viewer.windowBytes.length
    ) {
      void viewer.goToOffset(targetOffset).then(() => viewer.selectByte(targetOffset, extend));
      return;
    }
    void viewer.selectByte(targetOffset, extend);
  };

  return (
    <div className="hex-page" id="hex-viewer">
      <div className="hex-container">
        <nav className="hex-nav-bar" aria-label="Forensic utilities navigation">
          <a
            href="#analyse"
            className="hex-back-link"
            onClick={(e) => {
              e.preventDefault();
              navigateViaHash("", "/", onNavigateHome);
            }}
          >
            ← Back to Deepfake Analyser
          </a>
          <a
            href="#duplicate-detection"
            className="hex-back-link"
            onClick={(e) => {
              e.preventDefault();
              navigateViaHash("#duplicate-detection", "/duplicate-detection", onNavigateDuplicate);
            }}
          >
            Duplicate Image Detector
          </a>
          <a
            href="#sha256-generator"
            className="hex-back-link"
            onClick={(e) => {
              e.preventDefault();
              navigateViaHash("#sha256-generator", "/sha256-generator", onNavigateSha256);
            }}
          >
            SHA-256 Generator
          </a>
          <a
            href="#exif-viewer"
            className="hex-back-link"
            onClick={(e) => {
              e.preventDefault();
              navigateViaHash("#exif-viewer", "/exif-viewer", onNavigateExif);
            }}
          >
            Image Metadata &amp; EXIF Viewer
          </a>
          <a
            href="#file-signature-analyzer"
            className="hex-back-link"
            onClick={(e) => {
              e.preventDefault();
              navigateViaHash("#file-signature-analyzer", "/file-signature-analyzer", onNavigateSignature);
            }}
          >
            File Signature Analyzer
          </a>
        </nav>

        <header className="hex-header">
          <div className="hex-tag">Forensic Utilities · Raw Binary Inspection</div>
          <h1 className="hex-title">Hexadecimal File Viewer</h1>
          <p className="hex-desc">
            Inspect raw file bytes in synchronized hexadecimal and ASCII columns with bounded range reads, offset
            navigation, byte-sequence search, and signature highlighting.
          </p>

          <div className="hex-privacy-notice" role="note">
            <span aria-hidden="true">🛡️</span>
            <div>
              <strong>100% Client-Side Read-Only Inspection:</strong> Bytes are read on demand in bounded windows via{" "}
              <span className="hex-mono">File.slice()</span> inside your browser. Files are never uploaded, executed,
              modified, or persisted.
            </div>
          </div>
        </header>

        <HexFileUpload
          onFileSelected={(file) => void viewer.loadFile(file, null)}
          disabled={viewer.isLoading}
          hasFile={Boolean(viewer.file)}
          onClear={viewer.clearFile}
        />

        {viewer.error && <HexErrorState error={viewer.error} onClear={viewer.clearFile} />}

        {!viewer.file && !viewer.error && <HexEmptyState />}

        {viewer.file && viewer.fileInfo && (
          <div className="hex-workspace">
            {viewer.signatureHighlight ? (
              <section className="hex-sig-banner" aria-label="Highlighted signature evidence">
                <div>
                  <span className="hex-sig-banner__badge">
                    Signature Highlight · {viewer.signatureHighlight.status || "Evidence Loaded"}
                  </span>
                  <h3 className="hex-sig-banner__title">
                    {viewer.signatureHighlight.detectedFormat}
                  </h3>
                  <p className="hex-sig-banner__meta">
                    Highlighted region: offset{" "}
                    <span className="hex-mono">
                      0x{formatOffsetHex(viewer.signatureHighlight.offset, 1)}
                    </span>{" "}
                    ({viewer.signatureHighlight.offset.toLocaleString()}), length{" "}
                    <span className="hex-mono">{viewer.signatureHighlight.length} byte(s)</span>
                    {viewer.signatureHighlight.signatureHex
                      ? ` · Expected: ${viewer.signatureHighlight.signatureHex}`
                      : ""}
                    .
                    {viewer.signatureHighlight.evidenceBasis
                      ? ` ${viewer.signatureHighlight.evidenceBasis}`
                      : ""}{" "}
                    A matching header signature alone does not certify that the file is safe or authentic.
                  </p>
                </div>

                <button
                  type="button"
                  className="hex-btn-secondary"
                  onClick={() => void viewer.jumpToHighlight()}
                >
                  Focus Highlighted Bytes
                </button>
              </section>
            ) : (
              <div className="hex-neutral-banner" role="note">
                <strong>Raw Binary Mode:</strong> Opened independently without signature verification claims. Use{" "}
                <strong>File Signature Analyzer</strong> to detect and highlight header signatures automatically.
              </div>
            )}

            <HexViewerToolbar
              fileInfo={viewer.fileInfo}
              bytesPerRow={viewer.bytesPerRow}
              onChangeBytesPerRow={(width) => void viewer.setBytesPerRow(width)}
              onClear={viewer.clearFile}
              hasSignatureHighlight={Boolean(viewer.signatureHighlight)}
              onJumpToSignature={() => void viewer.jumpToHighlight()}
            />

            <HexNavigation
              windowOffset={viewer.windowOffset}
              windowLength={viewer.windowBytes.length}
              windowSize={viewer.windowSize}
              fileSize={viewer.file.size}
              isLoading={viewer.isLoading}
              onFirst={() => void viewer.goFirst()}
              onPrev={() => void viewer.prevPage()}
              onNext={() => void viewer.nextPage()}
              onLast={() => void viewer.goLast()}
              onJumpToOffset={(offset) => void viewer.goToOffset(offset)}
            />

            <HexSearch
              mode={viewer.searchMode}
              query={viewer.searchQuery}
              matches={viewer.searchMatches}
              activeMatchIndex={viewer.activeMatchIndex}
              isSearching={viewer.isSearching}
              searchError={viewer.searchError}
              searchTruncated={viewer.searchTruncated}
              searchedBytes={viewer.searchedBytes}
              fileSize={viewer.file.size}
              onModeChange={viewer.setSearchMode}
              onQueryChange={viewer.setSearchQuery}
              onSearch={(mode, query) => void viewer.runSearch(mode, query)}
              onCancelSearch={viewer.cancelOngoingSearch}
              onPrevMatch={() => void viewer.prevMatch()}
              onNextMatch={() => void viewer.nextMatch()}
            />

            <HexGrid
              windowOffset={viewer.windowOffset}
              windowBytes={viewer.windowBytes}
              fileSize={viewer.file.size}
              bytesPerRow={viewer.bytesPerRow}
              selection={viewer.selection}
              signatureHighlight={viewer.signatureHighlight}
              searchMatches={viewer.searchMatches}
              activeMatchIndex={viewer.activeMatchIndex}
              isLoading={viewer.isLoading}
              onSelectByte={(offset, extend) => void viewer.selectByte(offset, extend)}
              onKeyNavigateByte={handleKeyNavigateByte}
            />

            <HexSelectionDetails
              selection={viewer.selection}
              selectionBytes={viewer.selectionBytes}
              selectionError={viewer.selectionError}
              onClearSelection={viewer.clearSelection}
            />
          </div>
        )}
      </div>
    </div>
  );
}
