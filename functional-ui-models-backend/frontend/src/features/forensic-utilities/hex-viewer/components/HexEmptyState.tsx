/**
 * Empty state shown before a file is loaded into the Hex Viewer.
 */

export function HexEmptyState() {
  return (
    <div className="hex-empty-state">
      <div aria-hidden="true">
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.6">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <line x1="8" y1="8" x2="16" y2="8" />
          <line x1="8" y1="12" x2="16" y2="12" />
          <line x1="8" y1="16" x2="13" y2="16" />
        </svg>
      </div>
      <h3 className="hex-empty-title">No file loaded for binary inspection</h3>
      <p className="hex-empty-desc">
        Select or drop any file above—or open a detected signature directly from the File Signature Analyzer—to view
        raw byte offsets, uppercase hexadecimal values, and printable ASCII text.
      </p>
    </div>
  );
}
