import type { ModelInfo } from "../api/client";
import { MODELS } from "../config/models";
import { SectionHead } from "./Landing";

interface Props {
  byKey: (key: string) => ModelInfo | undefined;
}

/** One card per pretrained detector: what it looks for, where it fails, and whether it is loaded. */
export function ModelStats({ byKey }: Props) {
  return (
    <section className="section" id="models" aria-labelledby="models-h">
      <div className="container">
        <SectionHead id="models-h" label="Models" title="One detector per problem.">
          Generated images, swapped faces and cloned voices leave different traces, so each has its own model. Video
          reuses the face and voice models.
        </SectionHead>
        <ul className="cards">
          {Object.values(MODELS).map((spec) => {
            const live = byKey(spec.key);
            const status = live?.loaded ? "Ready" : live ? "Loading" : "Status unknown";
            return (
              <li className="card" key={spec.key}>
                <h3>{spec.checkName}</h3>
                <p>
                  <span className="card__limits">Known limits:</span> {spec.weakness}
                </p>
                <p className="card__id">{live?.name ?? spec.id}</p>
                <ul className="pills" aria-label="Details">
                  <li>{spec.architecture}</li>
                  <li>
                    <span className={`dot ${live?.loaded ? "dot--online" : live ? "dot--warming" : ""}`} aria-hidden="true" />
                    {status}
                  </li>
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
