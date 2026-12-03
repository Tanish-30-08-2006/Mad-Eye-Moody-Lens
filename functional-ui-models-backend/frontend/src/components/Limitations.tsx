import type { ModelInfo } from "../api/client";
import { BANDS, MODELS } from "../config/models";
import { Disclosure, SectionHeader, Tag, VerdictBadge } from "./ui";

const pct = (p: number) => `${Math.round(p * 100)}%`;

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
export function Limitations({ byKey }: { byKey: (key: string) => ModelInfo | undefined }) {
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
                <strong>Overall verdict equals the highest individual check score.</strong>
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
