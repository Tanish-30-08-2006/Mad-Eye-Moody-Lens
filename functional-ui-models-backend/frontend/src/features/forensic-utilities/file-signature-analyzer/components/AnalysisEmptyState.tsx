/**
 * Empty state shown before a file is chosen for signature analysis.
 */

export function AnalysisEmptyState() {
  return (
    <div className="sig-empty-state">
      <div aria-hidden="true">
        <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.6">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      </div>
      <h3 className="sig-empty-title">No file inspected yet</h3>
      <p className="sig-empty-desc">
        Select or drop any file above to read its binary magic-byte header, verify structural markers, and compare the
        detected format against its filename extension and browser-reported MIME type.
      </p>
    </div>
  );
}
