/**
 * Main container component for the Hexadecimal File Viewer forensic utility.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AppView } from "../../../../utils/app-navigation";
import { buildUrlForView } from "../../../../utils/app-navigation";
import type { HexViewerLaunchContext } from "../types/hex-viewer.types";
import { useHexViewer } from "../hooks/useHexViewer";
import { formatOffsetHex } from "../utils/hex-format";
import {
  focusHexByteCell,
  planHexKeyboardNavigation,
} from "../utils/keyboard-navigation";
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
  onNavigate?: (view: AppView) => void;
}

const HEX_NAV_LINKS: ReadonlyArray<{ view: AppView; href: string; label: string }> = [
  { view: "main", href: "#analyse", label: "← Back to Deepfake Analyser" },
  { view: "duplicate", href: "#duplicate-detection", label: "Duplicate Image Detector" },
  { view: "sha256", href: "#sha256-generator", label: "SHA-256 Generator" },
  { view: "exif", href: "#exif-viewer", label: "Image Metadata & EXIF Viewer" },
  { view: "signature", href: "#file-signature-analyzer", label: "File Signature Analyzer" },
];

export function HexViewerPage({
  launchContext = null,
  onNavigate,
}: HexViewerPageProps) {
  const viewer = useHexViewer();
  const { clearFile, loadFile } = viewer;
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const lastLaunchRef = useRef<HexViewerLaunchContext | null>(null);
  const navSeqRef = useRef(0);
  const [pendingFocus, setPendingFocus] = useState<{ offset: number; seq: number } | null>(null);

  // Apply external handoff when opened from File Signature Analyzer, and clear stale launch state if cleared
  useEffect(() => {
    if (launchContext?.file) {
      if (lastLaunchRef.current !== launchContext) {
        lastLaunchRef.current = launchContext;
        navSeqRef.current++;
        setPendingFocus(null);
        void loadFile(launchContext.file, launchContext.signatureHighlight);
      }
    } else if (lastLaunchRef.current !== null) {
      lastLaunchRef.current = null;
      navSeqRef.current++;
      setPendingFocus(null);
      clearFile();
    }
  }, [clearFile, launchContext, loadFile]);

  // Synchronize actual DOM keyboard focus after selection/window updates commit
  useLayoutEffect(() => {
    if (!pendingFocus || !viewer.file || viewer.isLoading) return;
    if (viewer.error) {
      setPendingFocus(null);
      return;
    }
    const inLoadedWindow =
      pendingFocus.offset >= viewer.windowOffset &&
      pendingFocus.offset < viewer.windowOffset + viewer.windowBytes.length;
    if (!inLoadedWindow) return;

    focusHexByteCell(gridContainerRef.current, pendingFocus.offset);
    setPendingFocus((curr) => (curr && curr.seq === pendingFocus.seq ? null : curr));
  }, [
    pendingFocus,
    viewer.error,
    viewer.file,
    viewer.isLoading,
    viewer.windowBytes,
    viewer.windowOffset,
  ]);

  const handleClearViewer = () => {
    navSeqRef.current++;
    setPendingFocus(null);
    viewer.clearFile();
  };

  const handleKeyNavigateByte = (targetOffset: number, extend: boolean) => {
    if (!viewer.file) return;
    const plan = planHexKeyboardNavigation(
      targetOffset,
      viewer.file.size,
      viewer.windowOffset,
      viewer.windowBytes.length
    );
    if (!plan) return;

    const seq = ++navSeqRef.current;
    setPendingFocus({ offset: plan.targetOffset, seq });

    if (plan.needsWindowLoad) {
      void viewer.goToOffset(plan.targetOffset).then(() => {
        if (navSeqRef.current !== seq) return;
        void viewer.selectByte(plan.targetOffset, extend);
      });
      return;
    }
    void viewer.selectByte(plan.targetOffset, extend);
  };

  return (
    <div className="hex-page" id="hex-viewer">
      <div className="hex-container">
        <nav className="hex-nav-bar" aria-label="Forensic utilities navigation">
          {HEX_NAV_LINKS.map((item) => (
            <a
              key={item.view}
              href={item.href}
              className="hex-back-link"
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
          onFileSelected={(file) => {
            navSeqRef.current++;
            setPendingFocus(null);
            void viewer.loadFile(file, null);
          }}
          disabled={viewer.isLoading}
          hasFile={Boolean(viewer.file)}
          onClear={handleClearViewer}
        />

        {viewer.error && <HexErrorState error={viewer.error} onClear={handleClearViewer} />}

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
              onClear={handleClearViewer}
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
              gridContainerRef={gridContainerRef}
              windowOffset={viewer.windowOffset}
              windowBytes={viewer.windowBytes}
              fileSize={viewer.file.size}
              bytesPerRow={viewer.bytesPerRow}
              selection={viewer.selection}
              signatureHighlight={viewer.signatureHighlight}
              searchMatches={viewer.searchMatches}
              activeMatchIndex={viewer.activeMatchIndex}
              isLoading={viewer.isLoading}
              onSelectByte={(offset, extend) => {
                navSeqRef.current++;
                setPendingFocus(null);
                void viewer.selectByte(offset, extend);
              }}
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
