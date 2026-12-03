import type { ModelInfo } from "../api/client";
import { MEDIA, MODELS } from "../config/models";
import type { BackendState } from "../hooks/useModels";
import { useReveal } from "../hooks/useReveal";
import { MEDIA_ICON } from "./Icons";
import { Disclosure, SectionHeader, Tag } from "./ui";

interface Props {
  byKey: (key: string) => ModelInfo | undefined;
  backendState?: BackendState;
}

/** One card per media type: live model status, architecture, licence, and known weakness. */
export function ModelStats({ byKey, backendState }: Props) {
  const { ref, shown } = useReveal<HTMLDivElement>();

  return (
    <section className="home-section" id="models" aria-labelledby="models-h">
      <div className="container">
        <SectionHeader
          eyebrow="Models"
          headingId="models-h"
          title="Pretrained classifiers."
          lede="Each media path combines specialised detectors; expand a card for model IDs, licences, and weaknesses."
        />

        <div ref={ref} className={`models-grid reveal ${shown ? "is-in" : ""}`}>
          {byKey("audio_ssl") && (
            <article className="model-card">
              <h3>SSL Anti-Spoofing</h3>
              <p>XLS-R + AASIST speech spoofing detector. Scores can be affected by recording quality and unseen synthesis methods.</p>
              <p>Review the upstream model and checkpoint licences before use.</p>
              <Tag accent={Boolean(byKey("audio_ssl")?.loaded)}>{byKey("audio_ssl")?.loaded ? "Loaded" : "Unavailable"}</Tag>
            </article>
          )}
          {Object.values(MEDIA).map((m) => {
            const Icon = MEDIA_ICON[m.type];
            return (
              <article className="model-card" key={m.type}>
                <div className="model-card__head">
                  <span className="label">
                    {m.label} · {m.mode === "job" ? "background job" : "instant"}
                  </span>
                  <span className="model-card__icon" aria-hidden="true">
                    <Icon />
                  </span>
                </div>

                <div className="model-card__metric mono">
                  {m.maxMb}
                  <small>MB MAX</small>
                </div>

                <ul className="model-card__list">
                  {m.pipeline.map((k) => {
                    const live = byKey(k);
                    const spec = MODELS[k];
                    return (
                      <li key={k} className="model-card__item">
                        <div className="model-card__item-top">
                          <span className="model-card__item-name">
                            <span
                              className={`dot ${
                                live?.loaded
                                  ? "dot--online"
                                  : live
                                    ? "dot--warming"
                                    : backendState === "offline"
                                      ? "dot--offline"
                                      : ""
                              }`}
                              title={
                                live?.loaded
                                  ? "Loaded"
                                  : live
                                    ? "Loading"
                                    : backendState === "offline"
                                      ? "Backend offline"
                                      : "Status unknown"
                              }
                              aria-hidden="true"
                            />
                            <span>{spec.checkName}</span>
                          </span>
                          <Tag accent={Boolean(live?.loaded)}>
                            {live?.loaded ? "Loaded" : live ? "Loading" : backendState === "offline" ? "Offline" : "Unknown"}
                          </Tag>
                        </div>

                        <Disclosure summary="Specs & limitations" meta={spec.licence}>
                          <div style={{ display: "grid", gap: 8 }}>
                            <div className="mono" style={{ fontSize: 12, color: "var(--ink)" }}>
                              {live?.name ?? spec.id} · {spec.architecture}
                            </div>
                            <p className="model-card__weakness">{spec.weakness}</p>
                          </div>
                        </Disclosure>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
