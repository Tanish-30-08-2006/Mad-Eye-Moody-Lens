import type { AnalysisResult, Direction, Evidence, EvidenceKind, Strength } from "../api/client";
import { Disclosure, Tag, VerdictBadge, type VerdictBand } from "./ui";

/**
 * "Why this verdict" (B3 summary[]) and the independent evidence (area A evidence[]).
 *
 * Both lists are plain-language strings written by the server and shown verbatim. Evidence
 * never changes the overall score; it sits next to it so a reader can weigh it themselves.
 * Direction is shown with colour + shape + text, like the verdicts.
 */

export const KIND_TEXT: Record<EvidenceKind, string> = {
  c2pa: "Content Credentials",
  watermark: "Watermark",
  ela: "Compression error",
  noise_residual: "Noise pattern",
  spectrum: "Frequency pattern",
  jpeg: "JPEG history",
  metadata: "Metadata",
  container: "File container",
  detector: "Second model",
  temporal: "Face over time",
  lip_sync: "Lip-sync",
  rppg: "Pulse signal (experimental)",
  known_match: "Known fake",
};

const STRENGTH_LABEL: Record<Strength, string> = {
  strong: "Strong",
  moderate: "Moderate",
  weak: "Weak",
  none: "No signal",
};

const DIRECTION: Record<Direction, { band: VerdictBand; label: string }> = {
  fake: { band: "likely_fake", label: "Points to manipulated" },
  real: { band: "likely_real", label: "Points to authentic" },
  neutral: { band: "neutral", label: "Neutral" },
};

const RANK: Record<Strength, number> = { strong: 0, moderate: 1, weak: 2, none: 3 };

function EvidenceRow({ ev }: { ev: Evidence }) {
  const d = DIRECTION[ev.direction] ?? DIRECTION.neutral;
  return (
    <li className="evidence__item">
      <div>
        <div className="check__name">{KIND_TEXT[ev.kind] ?? ev.kind}</div>
        <p className="evidence__text">{ev.summary}</p>
        <div className="check__model">
          <span className="mono">{ev.source}</span>
          <Tag>{STRENGTH_LABEL[ev.strength] ?? ev.strength}</Tag>
        </div>
      </div>
      <VerdictBadge band={ev.strength === "none" ? "neutral" : d.band} label={ev.strength === "none" ? "Neutral" : d.label} />
    </li>
  );
}

export function EvidencePanel({ result }: { result: AnalysisResult }) {
  const summary = result.summary ?? [];
  const evidence = [...(result.evidence ?? [])].sort((a, b) => RANK[a.strength] - RANK[b.strength]);
  const skipped = result.details?.evidence_skipped ?? [];
  if (summary.length === 0 && evidence.length === 0) return null;

  return (
    <section className="evidence" aria-labelledby={`why-${result.analysis_id}`}>
      {summary.length > 0 && (
        <>
          <span className="label" id={`why-${result.analysis_id}`}>
            Why this verdict
          </span>
          <ol className="evidence__why">
            {summary.map((s, i) => (
              // ids repeat when two models do the same check (e.g. "model.speech" with AASIST on)
              <li key={`${s.id}-${s.source}-${i}`}>
                <span>{s.text}</span>
                <span className="label mono">{STRENGTH_LABEL[s.strength] ?? s.strength}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      {evidence.length > 0 && (
        <Disclosure
          summary="Independent evidence"
          meta={`${evidence.length} check${evidence.length === 1 ? "" : "s"} · does not change the score`}
        >
          <ul className="evidence__list">
            {evidence.map((ev, i) => (
              <EvidenceRow key={`${ev.kind}-${i}`} ev={ev} />
            ))}
          </ul>
          {skipped.length > 0 && (
            <p className="note">Not run on this server: {skipped.join(", ")}.</p>
          )}
        </Disclosure>
      )}
    </section>
  );
}
