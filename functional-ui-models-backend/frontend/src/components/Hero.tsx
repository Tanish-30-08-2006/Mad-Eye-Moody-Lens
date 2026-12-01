import { useEffect, useState } from "react";
import type { BackendState } from "../hooks/useModels";
import type { ModelInfo } from "../api/client";
import { StatusDot } from "./Chrome";

interface Props {
  state: BackendState;
  models: ModelInfo[];
}

const SWAP_WORDS = ["images.", "voices.", "videos."] as const;

export function Hero({ state, models }: Props) {
  const [wordIndex, setWordIndex] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const timer = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % SWAP_WORDS.length);
    }, 2800);

    return () => window.clearInterval(timer);
  }, []);

  // Registry has image, face, audio + a composite "video" detector built on face.
  const core = models.filter((m) => m.key !== "video");
  const loaded = core.filter((m) => m.loaded).length;
  const badge =
    state === "offline"
      ? "Backend offline — start API on :8000"
      : state === "connecting"
        ? "Connecting to detectors"
        : `${loaded}/${core.length || 3} pretrained detectors loaded`;

  return (
    <section className="hero" id="top">
      <div className="container">
        <p className="mml-eyebrow">Mad-Eye Moody Lens · Media Forensics</p>

        <h1 className="hero__title">Verify reality before you believe it.</h1>

        <p className="hero__kicker" aria-label="Detection for images, voices and videos.">
          Detection for{" "}
          <span className="hero__swap-slot" aria-hidden="true">
            <span key={SWAP_WORDS[wordIndex]} className="hero__swap-word">
              {SWAP_WORDS[wordIndex]}
            </span>
          </span>
        </p>

        <div className="hero__bottom">
          <div>
            <p className="hero__lede">
              Upload a file to run three pretrained detectors,{" "}
              <strong>and get a clear answer when the evidence is inconclusive.</strong>
            </p>
            <div className="hero__status" role="status">
              <StatusDot state={state} />
              <span>
                {state === "offline" ? (
                  <>
                    <strong>Backend offline.</strong> Start the API on <span className="mono">:8000</span>.
                  </>
                ) : (
                  badge
                )}
              </span>
            </div>
          </div>

          <div className="hero__actions">
            <a className="mml-btn mml-btn--primary" href="#analyse">
              Analyse media
            </a>
            <a className="mml-btn mml-btn--secondary" href="#models">
              See the models
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
