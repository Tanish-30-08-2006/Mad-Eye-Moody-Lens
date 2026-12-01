import type { HistoryEntry } from "../hooks/useHistory";
import { MEDIA, VERDICT_TEXT } from "../config/models";
import { SectionHeader, VerdictBadge } from "./ui";

interface Props {
  entries: HistoryEntry[];
  onOpen: (e: HistoryEntry) => void;
  onClear: () => void;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function History({ entries, onOpen, onClear }: Props) {
  return (
    <section className="home-section" id="history" aria-labelledby="history-h">
      <div className="container">
        <div className="history-head-row">
          <SectionHeader
            eyebrow="History"
            headingId="history-h"
            title="Recent checks on this device."
            lede="Up to 20 recent results are kept locally in your browser. Media bytes are never stored."
          />

          {entries.length > 0 && (
            <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm" onClick={onClear}>
              Clear history
            </button>
          )}
        </div>

        {entries.length === 0 ? (
          <p className="note">Nothing here yet. Your recent checks will appear here on this device only.</p>
        ) : (
          <ul className="history-list">
            {entries.map((e) => {
              const v = VERDICT_TEXT[e.result.verdict];
              return (
                <li key={e.result.analysis_id + e.at}>
                  <button
                    type="button"
                    className="history-row-btn"
                    onClick={() => onOpen(e)}
                    aria-label={`Open result for ${e.fileName}: ${v.title}`}
                  >
                    <span className="label">{MEDIA[e.result.media_type].label}</span>
                    <span className="history-row__file">{e.fileName}</span>
                    <VerdictBadge band={e.result.verdict} label={v.short} />
                    <span className="history-row__meta">
                      {Math.round(e.result.fake_probability * 100)}% · {fmt(e.at)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
