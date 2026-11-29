import { useEffect, useState, type ReactNode, type SVGProps } from "react";
import { AUDIO_WINDOW_S, BANDS, MEDIA, VIDEO_FRAMES } from "../config/models";
import { AudioIcon, FaceIcon, ImageIcon, VideoIcon } from "./Icons";

/**
 * The page's explanatory sections: what is checked, the tools, the principles and the questions.
 * Copy states only what the software does; limits and numbers come from config/models.ts.
 */

const pct = (p: number) => `${Math.round(p * 100)}%`;

const icon: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6,
  strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
}; // prettier-ignore
const Glyph = ({ d }: { d: string }) => (
  <svg {...icon}>
    <path d={d} />
  </svg>
);
const COPIES = "M8 8h12v12H8zM4 16V4h12";
const HASH = "M9 4L7 20M17 4l-2 16M4 9h16M3.5 15h16";
const CAMERA = "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z";
const BROWSER = "M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01";
const CHAT = "M4 5h16v11H11l-5 4v-4H4z";
const PLUG = "M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4";
const TRASH = "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5";
const BALANCE = "M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z";
const LIST = "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2";

export function SectionHead({ id, label, title, children }: { id: string; label: string; title: string; children?: ReactNode }) {
  return (
    <div className="head">
      <p className="eyebrow">{label}</p>
      <h2 id={id}>{title}</h2>
      {children && <p className="head__lede">{children}</p>}
    </div>
  );
}

/** One word changes slowly; assistive tech and reduced-motion users get the first word only. */
export function RotatingWord({ words, everyMs = 2600 }: { words: readonly string[]; everyMs?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setI((v) => (v + 1) % words.length), everyMs);
    return () => window.clearInterval(t);
  }, [words.length, everyMs]);
  return (
    <span className="rotate">
      <span className="sr-only">{words[0]}</span>
      {/* Every word keeps its place, so the headline never changes height as the word changes. */}
      {words.map((w, n) => (
        <span key={w} aria-hidden="true" className={n === i ? "is-on" : ""}>
          {w}
        </span>
      ))}
    </span>
  );
}

const CHECKS: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <ImageIcon strokeWidth={1.6} />, title: "AI-generated images", body: "The whole picture is scored by a detector trained on images made by diffusion models." },
  { icon: <FaceIcon strokeWidth={1.6} />, title: "Swapped faces", body: "Faces are found, cropped and scored one by one, with a heatmap of the areas that drove each score." },
  { icon: <AudioIcon strokeWidth={1.6} />, title: "Cloned voices", body: `Speech is scored in ${AUDIO_WINDOW_S}-second windows, so you can see which part of a clip sounds synthetic.` },
  { icon: <VideoIcon strokeWidth={1.6} />, title: "Manipulated video", body: `${VIDEO_FRAMES} evenly spaced frames are checked for face manipulation, and the soundtrack for a synthetic voice.` },
  { icon: <Glyph d={CAMERA} />, title: "Hidden metadata", body: "The camera, date, location and editing software an image carries, read in your browser and never uploaded." },
  { icon: <Glyph d={COPIES} />, title: "Copies and near copies", body: "Batches of images are compared byte for byte and by appearance, to find reposts and edited versions." },
]; // prettier-ignore

export function Checks() {
  return (
    <section className="section" id="checks" aria-labelledby="checks-h">
      <div className="container">
        <SectionHead id="checks-h" label="What it checks" title="Six ways to look at a file." />
        <ul className="rows">
          {CHECKS.map((c) => (
            <li className="row" key={c.title}>
              <div className="row__title">
                <span className="glyph">{c.icon}</span>
                <h3>{c.title}</h3>
              </div>
              <p>{c.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const TOOLS: { d: string; title: string; body: string; href?: string }[] = [
  { d: COPIES, title: "Duplicate image detector", body: "Compare up to 20 images for exact copies and near matches.", href: "#duplicate-detection" },
  { d: HASH, title: "SHA-256 generator", body: "Fingerprint files and check them against a saved manifest.", href: "#sha256-generator" },
  { d: CAMERA, title: "Metadata and EXIF viewer", body: "Read the camera, date, location and software an image carries.", href: "#exif-viewer" },
  { d: BROWSER, title: "Chrome extension", body: "Check images, video and tab audio on the page you are reading." },
  { d: CHAT, title: "Telegram bot", body: "Send a photo, voice note or video and get the verdict in the chat." },
  { d: PLUG, title: "Your own AI provider", body: "Connect an external image API, or check audio with ZeroTrue, using your own key." },
]; // prettier-ignore

export function Tools() {
  return (
    <section className="section" id="tools" aria-labelledby="tools-h">
      <div className="container">
        <SectionHead id="tools-h" label="Tools" title="Use it where the media is." />
        <ul className="cells">
          {TOOLS.map((t) => (
            <li className="cell" key={t.title}>
              <span className="glyph">
                <Glyph d={t.d} />
              </span>
              <h3>{t.href ? <a href={t.href}>{t.title}</a> : t.title}</h3>
              <p>{t.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const PRINCIPLES = [
  { d: BALANCE, title: "Uncertain is an answer", body: `Scores between ${pct(BANDS.low)} and ${pct(BANDS.high)} are reported as uncertain instead of being forced into real or fake.` },
  { d: TRASH, title: "Your file is deleted", body: "The server removes an upload as soon as its analysis ends. Scores and heatmaps are kept for 7 days." },
  { d: LIST, title: "Every verdict has reasons", body: "Each result shows the score of every check behind it, where the face model looked, and what the models are known to miss." },
]; // prettier-ignore

export function Principles() {
  return (
    <section className="section" id="principles" aria-labelledby="principles-h">
      <div className="container">
        <SectionHead id="principles-h" label="How we judge" title="An estimate, with its reasons shown." />
        <ul className="pillars">
          {PRINCIPLES.map((p) => (
            <li className="pillar" key={p.title}>
              <span className="glyph">
                <Glyph d={p.d} />
              </span>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const FAQ: [string, string][] = [
  ["Can it prove that a file is fake?", "No. Every verdict is an estimate from pretrained research models, not forensic proof. Use it as one signal next to the source and the context."],
  ["Which files can I check?", `Images up to ${MEDIA.image.maxMb} MB (${MEDIA.image.formatsLabel}), audio up to ${MEDIA.audio.maxMb} MB (${MEDIA.audio.formatsLabel}) and video up to ${MEDIA.video.maxMb} MB (${MEDIA.video.formatsLabel}).`],
  ["What happens to my file?", "It is analysed and then deleted from the server. If you choose an external or cloud provider, that provider receives the file and its own retention rules apply."],
  ["Do I need an account?", "No. You can run an analysis without signing in."],
  ["Why does it say uncertain?", "The checks did not give a clear answer. Heavy compression, screenshots, filters and small faces are common reasons."],
]; // prettier-ignore

export function Faq() {
  return (
    <section className="section" id="faq" aria-labelledby="faq-h">
      <div className="container">
        <SectionHead id="faq-h" label="FAQ" title="Questions, answered." />
        <dl className="faq">
          {FAQ.map(([q, a]) => (
            <div className="faq__row" key={q}>
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="section section--dark" id="start" aria-labelledby="start-h">
      <div className="container closing">
        <SectionHead id="start-h" label="Start" title="Not sure about a file?">
          Check it here first. Treat the verdict as one signal, next to where the file came from and who shared it.
        </SectionHead>
        <div className="closing__card">
          <dl>
            {Object.values(MEDIA).map((m) => (
              <div key={m.type}>
                <dt>{m.label}</dt>
                <dd>
                  {m.formatsLabel}, up to {m.maxMb} MB
                </dd>
              </div>
            ))}
          </dl>
          <a className="btn" href="#analyse">
            <span>Analyse a file</span>
          </a>
        </div>
      </div>
    </section>
  );
}
