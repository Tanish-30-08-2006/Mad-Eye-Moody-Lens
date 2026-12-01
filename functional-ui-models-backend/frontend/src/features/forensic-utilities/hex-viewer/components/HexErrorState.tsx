/**
 * Error banner for invalid files, slice failures, or offset errors.
 */

interface HexErrorStateProps {
  error: string;
  onClear?: () => void;
}

export function HexErrorState({ error, onClear }: HexErrorStateProps) {
  return (
    <div className="hex-error-card" role="alert">
      <div>
        <h3 className="hex-error-title">Binary Read Error</h3>
        <p className="hex-error-desc">{error}</p>
      </div>
      {onClear && (
        <button type="button" className="hex-btn-secondary" onClick={onClear}>
          Reset
        </button>
      )}
    </div>
  );
}
