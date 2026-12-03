import type { ModelInfo } from "../api/client";
import { MEASURED, type MeasuredCard } from "../config/measured.generated";
import { BANDS, MODELS, type RegistryKey } from "../config/models";
import { Disclosure, SectionHeader, Tag, VerdictBadge } from "./ui";

const pct = (p: number) => `${Math.round(p * 100)}%`;

const fixed = (v: number | null, d = 2) => (v === null ? "–" : v.toFixed(d));
const rate = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);

/**
 * C4: what the team *measured* (generated from docs/benchmarks/ by scripts/model_cards.py),
 * next to what the publisher states. An unbenchmarked model says so instead of showing nothing.
 */
export function Measured({ card }: { card: MeasuredCard }) {
  const b = card.benchmark;
  if (!b) {
    return (
      <p className="mono measured measured--pending">
        Not benchmarked by the team yet. The only accuracy figures are the publisher&rsquo;s.
      </p>
    );
  }
  return (
    <div className="measured">
      <span className="label">
        Measured · {b.dataset ?? "benchmark"} · {b.date} · n = {b.n}
      </span>
      <dl className="kv">
        <dt>ROC-AUC</dt>
        <dd className="mono">{fixed(b.auc, 3)}</dd>
        <dt>Equal error rate</dt>
        <dd className="mono">{rate(b.eer)}</dd>
        <dt>Real files flagged</dt>
        <dd className="mono">{rate(b.falseAlarmRate)}</dd>
        <dt>Fakes missed</dt>
        <dd className="mono">{rate(b.missRate)}</dd>
        <dt>Left uncertain</dt>
        <dd className="mono">{rate(b.uncertainRate)}</dd>
      </dl>
      {card.weaknesses.length > 0 && (
        <ul className="measured__weak">
          {card.weaknesses.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {!card.robustnessTested && <p className="mono measured--pending">Robustness to recompression not measured yet.</p>}
    </div>
  );
}

const KNOWN_FAILURES = [
  {
    lead: "Cross-dataset generalisation:",
    text: "unseen generators and distributions degrade reliability relative to benchmark scores.",
  },
  {
    lead: "Compression & resizing:",
    text: "re-encoded screenshots or filters can inflate fake scores or obscure real artefacts.",
  },
  {
    lead: "Face visibility:",
    text: "face manipulation runs only when a clear mostly frontal face is detected.",
  },
  {
    lead: "Audio anti-spoofing:",
    text: "noise, compression, channel conditions and unseen speech synthesis can affect SSL model scores.",
  },
  {
    lead: "Uncalibrated confidence:",
    text: "band cut-offs reflect raw model confidence, not forensic proof.",
  },
];

/** Limitations — sticky left heading, two-column hairline rows right with expandable model cards. */
export function Limitations({ byKey, measured = MEASURED }: { byKey: (key: string) => ModelInfo | undefined; measured?: Record<RegistryKey, MeasuredCard> }) {
  return (
    <section className="home-section" id="limitations" aria-labelledby="limits-h">
      <div className="container split-faq">
        <div className="split-faq__sticky">
          <SectionHeader
            eyebrow="Limitations"
            headingId="limits-h"
            title="Read before you trust."
            lede={
              <>
                <strong>Important limitation:</strong> this is a non-commercial coursework system using pretrained
                models — not a certified forensic lab.
              </>
            }
          />
        </div>

        <div className="faq-list">
          <div className="faq-item">
            <h3 className="faq-item__q">What the verdicts mean</h3>
            <div className="faq-item__a">
              <div className="bands-grid">
                <div className="bands-grid__row">
                  <VerdictBadge band="likely_real" label="Authentic" />
                  <span className="mono">score ≤ {pct(BANDS.low)}</span>
                </div>
                <div className="bands-grid__row">
                  <VerdictBadge band="uncertain" label="Uncertain" />
                  <span className="mono">
                    {pct(BANDS.low)} – {pct(BANDS.high)}
                  </span>
                </div>
                <div className="bands-grid__row">
                  <VerdictBadge band="likely_fake" label="Manipulated" />
                  <span className="mono">score ≥ {pct(BANDS.high)}</span>
                </div>
              </div>
              <p className="note">
                <strong>The result explains whether the server used the highest score, a weighted average or pooled scores. Provenance policy can override the verdict.</strong>
              </p>
            </div>
          </div>

          <div className="faq-item">
            <h3 className="faq-item__q">Known failure cases</h3>
            <ul className="faq-item__a" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8 }}>
              {KNOWN_FAILURES.map((f) => (
                <li key={f.lead}>
                  <strong>{f.lead}</strong> {f.text}
                </li>
              ))}
            </ul>
          </div>

          <div className="faq-item">
            <h3 className="faq-item__q">Licence notice</h3>
            <p className="faq-item__a">
              <strong>Non-commercial coursework only.</strong> The image detector carries a CC BY-NC 3.0 licence and
              the face model is restricted to research and education.
            </p>
          </div>

          <div className="faq-item">
            <h3 className="faq-item__q">Model cards &amp; training details</h3>
            <div className="faq-item__a" style={{ display: "grid", gap: 10 }}>
              {Object.values(MODELS).map((m) => {
                const live = byKey(m.key);
                return (
                  <Disclosure key={m.key} box summary={m.checkName} meta={m.licence}>
                    <div style={{ display: "grid", gap: 10 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <a href={m.url} target="_blank" rel="noreferrer" className="mono" style={{ fontSize: 13 }}>
                          {live?.name ?? m.id}
                        </a>
                        <Tag>{m.architecture}</Tag>
                      </div>
                      <dl className="kv" style={{ margin: 0 }}>
                        <dt>Input</dt>
                        <dd>{m.input}</dd>
                        <dt>Trained on</dt>
                        <dd>{m.trainedOn}</dd>
                        <dt>Licence</dt>
                        <dd>{m.licence}</dd>
                      </dl>
                      <p className="note">{m.weakness}</p>
                      <Measured card={measured[m.key]} />
                    </div>
                  </Disclosure>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
