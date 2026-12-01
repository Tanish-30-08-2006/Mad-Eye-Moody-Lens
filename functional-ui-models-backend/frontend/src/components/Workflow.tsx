import { AUDIO_WINDOW_S, BANDS, MEDIA, VIDEO_FRAMES } from "../config/models";
import { SectionHeader } from "./ui";

const pct = (p: number) => `${Math.round(p * 100)}%`;

const STEPS = [
  {
    num: "01",
    title: "Validate the upload.",
    body: (
      <>
        <strong>Sniffs magic bytes on the server</strong> inside {MEDIA.image.maxMb}/{MEDIA.audio.maxMb}/
        {MEDIA.video.maxMb} MB caps and deletes temporary files when done.
      </>
    ),
  },
  {
    num: "02",
    title: "Run specialised models.",
    body: (
      <>
        <strong>Analyses frames and windows</strong> — Swin + face crops for images, {AUDIO_WINDOW_S} s audio
        windows, and {VIDEO_FRAMES} video frames with soundtrack.
      </>
    ),
  },
  {
    num: "03",
    title: "Report a clear band.",
    body: (
      <>
        <strong>Takes the highest check score:</strong> ≤ {pct(BANDS.low)} Authentic, {pct(BANDS.low)}–
        {pct(BANDS.high)} Uncertain, ≥ {pct(BANDS.high)} Manipulated.
      </>
    ),
  },
];

export function Workflow() {
  return (
    <section className="home-section" id="how" aria-labelledby="how-h">
      <div className="container">
        <SectionHeader
          eyebrow="How it works"
          headingId="how-h"
          title="Three steps, no hidden logic."
          lede="From upload to score, with explicit limits."
        />

        <div className="workflow-cols">
          {STEPS.map((s) => (
            <article key={s.num} className="workflow-col">
              <span className="workflow-col__num mono">{s.num}</span>
              <h3 className="workflow-col__title">{s.title}</h3>
              <p className="workflow-col__body">{s.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
