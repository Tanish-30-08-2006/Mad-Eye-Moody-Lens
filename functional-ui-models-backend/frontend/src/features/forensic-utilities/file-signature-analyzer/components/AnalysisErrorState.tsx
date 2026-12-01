/**
 * Error state card displayed when file reading or validation fails.
 */

interface AnalysisErrorStateProps {
  error: string;
  onClear?: () => void;
}

export function AnalysisErrorState({ error, onClear }: AnalysisErrorStateProps) {
  return (
    <div className="sig-error-card" role="alert">
      <div>
        <h3 className="sig-error-title">Unable to Inspect File</h3>
        <p className="sig-error-desc">{error}</p>
      </div>
      {onClear && (
        <button type="button" className="sig-btn-secondary" onClick={onClear}>
          Reset
        </button>
      )}
    </div>
  );
}
