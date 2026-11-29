import type { BackendState } from "../hooks/useModels";
import type { ModelInfo } from "../api/client";
import { StatusDot } from "./Chrome";
import { RotatingWord } from "./Landing";

interface Props {
  state: BackendState;
  models: ModelInfo[];
}

const WORDS = ["share it.", "believe it.", "report it."] as const;

export function Hero({ state, models }: Props) {
  // Registry has image, face, audio + a composite "video" detector built on face.
  const core = models.filter((m) => m.key !== "video");
  const loaded = core.filter((m) => m.loaded).length;
  const badge =
    state === "offline"
      ? "Detection service offline"
      : state === "connecting"
        ? "Connecting to the detectors"
        : `${loaded} of ${core.length || 3} detectors ready`;

  return (
    <section className="hero" id="top">
      <div className="container">
        <p className="eyebrow">Deepfake detection</p>
        <h1>
          Check it before
          <br />
          you <RotatingWord words={WORDS} />
        </h1>
        <div className="hero__foot">
          <div>
            <p className="hero__lede">
              Upload an image, a voice clip or a video. Pretrained detectors estimate whether it was generated or
              manipulated. <strong>When they can&rsquo;t tell, they say so.</strong>
            </p>
            <p className="hero__status" role="status">
              <StatusDot state={state} />
              <span>{badge}</span>
            </p>
          </div>
          <div className="hero__actions">
            <a className="btn" href="#analyse">
              <span>Analyse a file</span>
            </a>
            <a className="btn btn--ghost" href="#checks">
              <span>See what it checks</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
