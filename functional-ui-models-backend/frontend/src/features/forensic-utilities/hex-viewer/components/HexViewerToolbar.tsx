/**
 * Toolbar displaying untrusted file metadata and row-width / reset controls.
 */

import type { BytesPerRow, HexFileMetadata } from "../types/hex-viewer.types";

interface HexViewerToolbarProps {
  fileInfo: HexFileMetadata;
  bytesPerRow: BytesPerRow;
  onChangeBytesPerRow: (width: BytesPerRow) => void;
  onClear: () => void;
  hasSignatureHighlight?: boolean;
  onJumpToSignature?: () => void;
}

export function HexViewerToolbar({
  fileInfo,
  bytesPerRow,
  onChangeBytesPerRow,
  onClear,
  hasSignatureHighlight = false,
  onJumpToSignature,
}: HexViewerToolbarProps) {
  return (
    <section className="hex-card" aria-labelledby="hex-file-summary-title">
      <div className="hex-toolbar-top">
        <div>
          <h2 id="hex-file-summary-title" className="hex-card-title hex-mono">
            {fileInfo.sanitizedFileName}
          </h2>
          <p className="hex-card-sub">
            Read-only binary view. Filename and browser MIME are untrusted metadata labels.
          </p>
        </div>

        <div className="hex-control-group">
          <span className="hex-meta-label" style={{ marginRight: "4px" }}>
            Row Width:
          </span>
          {([8, 16, 32] as const).map((width) => (
            <button
              key={width}
              type="button"
              className={`hex-btn-secondary ${bytesPerRow === width ? "is-active" : ""}`}
              onClick={() => onChangeBytesPerRow(width)}
              aria-pressed={bytesPerRow === width}
            >
              {width} B
            </button>
          ))}
          {hasSignatureHighlight && onJumpToSignature && (
            <button type="button" className="hex-btn-secondary" onClick={onJumpToSignature}>
              Jump to Signature
            </button>
          )}
          <button type="button" className="hex-btn-secondary" onClick={onClear}>
            Clear / Reset
          </button>
        </div>
      </div>

      <div className="hex-meta-strip">
        <div className="hex-meta-cell">
          <span className="hex-meta-label">File Size</span>
          <span className="hex-meta-value">{fileInfo.formattedSize}</span>
        </div>
        <div className="hex-meta-cell">
          <span className="hex-meta-label">Total Bytes</span>
          <span className="hex-meta-value hex-mono">{fileInfo.fileSize.toLocaleString()}</span>
        </div>
        <div className="hex-meta-cell">
          <span className="hex-meta-label">Filename Extension</span>
          <span className="hex-meta-value hex-mono">
            {fileInfo.extension ? `.${fileInfo.extension}` : "(none)"}
          </span>
        </div>
        <div className="hex-meta-cell">
          <span className="hex-meta-label">Browser MIME Type</span>
          <span className="hex-meta-value hex-mono">
            {fileInfo.browserMimeType || "(not reported)"}
          </span>
        </div>
      </div>
    </section>
  );
}
