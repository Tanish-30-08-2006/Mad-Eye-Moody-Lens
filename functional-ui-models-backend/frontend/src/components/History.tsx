import type { HistoryEntry } from "../hooks/useHistory";
import { MEDIA, VERDICT_TEXT } from "../config/models";
import type { ExternalVerdict } from "../services/externalProvider";
import { SectionHeader, VerdictBadge, type VerdictBand } from "./ui";

interface Props {
  entries: HistoryEntry[];
  onOpen: (e: HistoryEntry) => void;
  onClear: () => void;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const EXTERNAL_BADGE: Record<ExternalVerdict, { band: VerdictBand; label: string }> = {
  likely_ai: { band: "likely_fake", label: "Likely AI" },
  likely_not_ai: { band: "likely_real", label: "Likely Real" },
  uncertain: { band: "uncertain", label: "Uncertain" },
  inconclusive: { band: "neutral", label: "Inconclusive" },
};

export function History({ entries, onOpen, onClear }: Props) {
  return (
    <section className="home-section" id="history" aria-labelledby="history-h">
      <div className="container">
        <div className="history-head-row">
          <SectionHeader
            eyebrow="History"
            headingId="history-h"
            title="Recent checks on this device."
            lede="Up to 20 recent results are kept locally in your browser. Media bytes and API credentials are never stored."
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
            {entries.map((e, idx) => {
              if (e.kind === "external" && e.externalResult) {
                const ext = e.externalResult;
                const badge = EXTERNAL_BADGE[ext.verdict] || EXTERNAL_BADGE.inconclusive;
                const mediaLabel = MEDIA[ext.modality]?.label ?? ext.modality;
                const confLabel =
                  typeof ext.confidence === "number" && Number.isFinite(ext.confidence)
                    ? `${Math.round(ext.confidence * 100)}%`
                    : "N/A";
                return (
                  <li key={`${ext.id}-${e.at}-${idx}`}>
                    <button
                      type="button"
                      className="history-row-btn"
                      onClick={() => onOpen(e)}
                      aria-label={`Open external result for ${e.fileName}: ${ext.providerName} ${ext.model} (${badge.label})`}
                    >
                      <span className="label">{mediaLabel}</span>
                      <span className="history-row__file">
                        {e.fileName}
                        <span className="note" style={{ marginLeft: 8, fontWeight: 400 }}>
                          · {ext.providerName} ({ext.model})
                        </span>
                      </span>
                      <VerdictBadge band={badge.band} label={badge.label} />
                      <span className="history-row__meta">
                        {confLabel} · {fmt(e.at)}
                      </span>
                    </button>
                  </li>
                );
              }

              const res = e.result;
              if (!res) return null;
              const v = VERDICT_TEXT[res.verdict];
              return (
                <li key={`${res.analysis_id}-${e.at}-${idx}`}>
                  <button
                    type="button"
                    className="history-row-btn"
                    onClick={() => onOpen(e)}
                    aria-label={`Open result for ${e.fileName}: ${v.title}`}
                  >
                    <span className="label">{MEDIA[res.media_type].label}</span>
                    <span className="history-row__file">{e.fileName}</span>
                    <VerdictBadge band={res.verdict} label={v.short} />
                    <span className="history-row__meta">
                      {Math.round(res.fake_probability * 100)}% · {fmt(e.at)}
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
