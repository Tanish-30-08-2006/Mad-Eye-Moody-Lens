import { useEffect, useRef, useState } from "react";
import type { BrowserModel } from "../api/client";
import { VERDICT_TEXT, verdictFor } from "../config/models";
import { classifyOnDevice } from "../lib/onDevice";
import { ScanLine } from "./ScanLine";

type State =
  | { stage: "idle" }
  | { stage: "loading"; fraction: number | null }
  | { stage: "done"; p: number }
  | { stage: "error"; message: string };

/**
 * F3 "privacy mode": a provisional check of the selected image in this browser. Nothing is
 * uploaded. The full analysis (face model, forensics, known fakes) still needs the server,
 * through the regular Analyse button, and only if the person chooses to send the file.
 */
export function OnDeviceCheck({ file, model, busy }: { file: File | null; model: BrowserModel; busy: boolean }) {
  const [state, setState] = useState<State>({ stage: "idle" });
  const generation = useRef(0);
  useEffect(() => {
    setState({ stage: "idle" });
    return () => { generation.current++; };
  }, [file, model.path, model.name]);

  const run = async () => {
    if (!file) return;
    const current = ++generation.current;
    const update = (next: State) => {
      if (generation.current === current) setState(next);
    };
    update({ stage: "loading", fraction: null });
    try {
      const p = await classifyOnDevice(file, model, (fraction) => update({ stage: "loading", fraction }));
      update({ stage: "done", p });
    } catch (e) {
      console.warn("on-device check failed", e);
      update({ stage: "error", message: "This browser couldn't run the check. Use the Analyse button instead." });
    }
  };

  const verdict = state.stage === "done" ? verdictFor(state.p) : null;
  return (
    <div className="ondevice">
      <span className="label">Privacy mode · check on this device</span>
      <p className="ondevice__note">
        Runs the image model in your browser: the image never leaves this device. The {model.size_mb} MB model
        downloads once. The result is provisional; the full analysis also checks faces and forensic traces on the
        server.
      </p>
      <button
        className="mml-btn mml-btn--ghost"
        type="button"
        disabled={!file || busy || state.stage === "loading"}
        onClick={() => void run()}
      >
        <span>{state.stage === "loading" ? "Checking on this device" : "Check on my device"}</span>
      </button>
      {state.stage === "loading" && (
        <div aria-live="polite">
          <span className="label">
            {state.fraction === null ? "Analysing in your browser" : `Downloading the model · ${Math.round(state.fraction * 100)}%`}
          </span>
          <ScanLine running value={state.fraction ?? undefined} label="On-device check progress" />
        </div>
      )}
      {state.stage === "done" && verdict && (
        <div className="ondevice__result" role="status">
          <span className={`verdict-chip v-${verdict}`}>
            <span className="vmark" aria-hidden="true" />
            {VERDICT_TEXT[verdict].short}
          </span>
          <span className="mono">{Math.round(state.p * 100)}% · provisional, on this device</span>
          <span className="ondevice__note">For the full result, use Analyse (this sends the file to the server).</span>
        </div>
      )}
      {state.stage === "error" && (
        <p className="note" role="alert">
          {state.message}
        </p>
      )}
      <span className="ondevice__licence">Model: {model.model_id} · {model.licence}</span>
    </div>
  );
}
