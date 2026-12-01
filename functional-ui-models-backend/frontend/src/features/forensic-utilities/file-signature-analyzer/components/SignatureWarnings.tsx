/**
 * Displays forensic warnings and explicit format-identification limitations.
 */

interface SignatureWarningsProps {
  warnings: string[];
  limitations: string[];
}

export function SignatureWarnings({ warnings, limitations }: SignatureWarningsProps) {
  return (
    <section className="sig-warnings-grid" aria-label="Warnings and forensic limitations">
      {warnings.length > 0 && (
        <div className="sig-warn-panel">
          <h3 className="sig-panel-heading">Inspection Observations &amp; Warnings</h3>
          <ul className="sig-bullet-list">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="sig-limit-panel">
        <h3 className="sig-panel-heading">Forensic Scope &amp; Limitations</h3>
        <ul className="sig-bullet-list">
          {limitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
