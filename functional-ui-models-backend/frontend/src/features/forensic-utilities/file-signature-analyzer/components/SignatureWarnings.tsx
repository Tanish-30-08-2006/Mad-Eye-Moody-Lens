/**
 * Displays forensic warnings and explicit format-identification limitations.
 */

import { Disclosure } from "../../../../components/ui";

interface SignatureWarningsProps {
  warnings: string[];
  limitations: string[];
}

export function SignatureWarnings({ warnings, limitations }: SignatureWarningsProps) {
  return (
    <section style={{ display: "grid", gap: 16 }} aria-label="Warnings and forensic limitations">
      {warnings.length > 0 && (
        <div className="sig-warn-panel" role="status">
          <h3 className="sig-panel-heading">Inspection Observations &amp; Warnings</h3>
          <ul className="sig-bullet-list">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      <Disclosure
        box
        summary="Forensic scope & format limitations"
        meta={`${limitations.length} notes`}
      >
        <ul className="sig-bullet-list">
          {limitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </Disclosure>
    </section>
  );
}
