/**
 * Forensic metadata limitations and investigative guidance card.
 */

import { Disclosure } from "../../../../components/ui";

interface MetadataWarningsProps {
  warnings: string[];
  limitations: string[];
}

export function MetadataWarnings({ warnings, limitations }: MetadataWarningsProps) {
  return (
    <div className="exif-warnings-wrap">
      {warnings.length > 0 && (
        <div className="exif-warning-banner" role="status">
          <h4 className="exif-warning-title">Parsing Notes &amp; Observations</h4>
          <ul className="exif-warning-list">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <Disclosure
        box
        summary="Metadata scope & forensic limitations"
        meta={`${limitations.length} notes`}
      >
        <ul className="exif-limitations-list">
          {limitations.map((lim) => (
            <li key={lim}>{lim}</li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
