import type { AppView } from "../utils/app-navigation";
import { AUDIO_WINDOW_S, BANDS, MEDIA, MODELS, VIDEO_FRAMES } from "../config/models";
import {
  AudioIcon,
  BracketsIcon,
  CameraIcon,
  DuplicateIcon,
  HashIcon,
  ImageIcon,
  LandmarkIcon,
  PenSearchIcon,
  SendIcon,
  ShieldIcon,
  SignatureIcon,
  UserIcon,
  VideoIcon,
} from "./Icons";
import { Row, SectionHeader } from "./ui";

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** Services slot: three backend detectors + five client/utility tools in hairline rows. */
export function DetectorsAndTools({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const scrollToAnalyser = () => {
    document.querySelector("#analyse")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="home-section" id="tools" aria-labelledby="tools-h">
      <div className="container">
        <SectionHeader
          eyebrow="Capabilities"
          headingId="tools-h"
          title="Three detectors. Five tools."
          lede={
            <>
              Deepfake detection runs on the backend.{" "}
              <strong>Four of the five inspection utilities run locally in your browser.</strong>
            </>
          }
        />

        <div className="mml-row-list">
          <Row
            active
            icon={<ImageIcon />}
            title="Image analysis."
            description="Checks whole-image synthesis and cropped faces, with client-rendered Grad-CAM overlays."
            href="#analyse"
            onClick={(e) => {
              e.preventDefault();
              scrollToAnalyser();
            }}
          />
          <Row
            icon={<AudioIcon />}
            title="Audio analysis."
            description={`Scores ${AUDIO_WINDOW_S}-second speech windows for synthetic audio, with optional ZeroTrue cloud routing.`}
            href="#analyse"
            onClick={(e) => {
              e.preventDefault();
              scrollToAnalyser();
            }}
          />
          <Row
            icon={<VideoIcon />}
            title="Video analysis."
            description={`Samples ${VIDEO_FRAMES} video frames for face manipulation and checks the extracted soundtrack.`}
            href="#analyse"
            onClick={(e) => {
              e.preventDefault();
              scrollToAnalyser();
            }}
          />
          <Row
            icon={<DuplicateIcon />}
            title="Duplicate Image Detector."
            description="Compares 2–20 images via API using SHA-256 and perceptual hashes, with PDF export."
            href="#duplicate-detection"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("duplicate");
            }}
          />
          <Row
            icon={<HashIcon />}
            title="SHA-256 Generator & Comparator."
            description="Computes cryptographic file digests, compares hashes, and verifies manifests locally."
            href="#sha256-generator"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("sha256");
            }}
          />
          <Row
            icon={<CameraIcon />}
            title="Image Metadata & EXIF Viewer."
            description="Extracts camera tags, timestamps, software markers, and GPS coordinates locally."
            href="#exif-viewer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("exif");
            }}
          />
          <Row
            icon={<SignatureIcon />}
            title="File Signature Analyzer."
            description="Identifies binary magic bytes and flags extension or MIME mismatches locally."
            href="#file-signature-analyzer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("signature");
            }}
          />
          <Row
            icon={<BracketsIcon />}
            title="Hex Viewer."
            description="Inspects raw hexadecimal and ASCII byte windows, offsets, and signatures locally."
            href="#hex-viewer"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("hex");
            }}
          />
        </div>
      </div>
    </section>
  );
}

/** Industries / stakeholder roles slot mapped strictly to the four real roles in the app. */
export function WhoItsFor({ onOpenModal }: { onOpenModal: () => void }) {
  const roles = [
    {
      title: "Guest",
      icon: <UserIcon />,
      desc: "Open access with zero login required for quick image, audio, or video verification and local forensic utilities.",
      action: "Use as guest",
    },
    {
      title: "Journalist",
      icon: <PenSearchIcon />,
      desc: "Editorial workspace with Grad-CAM attention inspection and case-ready documentation during source review.",
      action: "Sign in as Journalist",
    },
    {
      title: "Social media platform",
      icon: <ShieldIcon />,
      desc: "Trust and safety view tailored for account moderation workflows and escalation records.",
      action: "Sign in as Social media platform",
    },
    {
      title: "Government official",
      icon: <LandmarkIcon />,
      desc: "Verified clearance flow restricted to official government domains for statutory case documentation.",
      action: "Sign in as Government official",
    },
  ];

  return (
    <section className="home-section" aria-labelledby="who-h">
      <div className="container">
        <SectionHeader
          eyebrow="Who it's for"
          headingId="who-h"
          title="Built for people who have to be sure."
          lede="Four workspace roles reflect the stakeholder permissions wired into this coursework system."
        />

        <div className="verticals-grid">
          {roles.map((role) => (
            <article key={role.title} className="vertical-card">
              <div>
                <div className="vertical-card__head">
                  <span className="vertical-card__icon" aria-hidden="true">
                    {role.icon}
                  </span>
                  <h3 className="vertical-card__title">{role.title}</h3>
                </div>
                <p className="vertical-card__desc" style={{ marginTop: 14 }}>
                  {role.desc}
                </p>
              </div>
              <button type="button" className="vertical-card__action" onClick={onOpenModal}>
                {role.action}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Factual FAQ drawn strictly from repo configuration and privacy architecture. */
export function FaqSection() {
  const items = [
    {
      q: "What does Mad-Eye Moody Lens do.",
      a: (
        <>
          It runs pretrained classifiers to estimate AI generation or face manipulation,{" "}
          <strong>paired with client-side inspection tools.</strong>
        </>
      ),
    },
    {
      q: "How accurate are the verdicts.",
      a: (
        <>
          <strong>Scores reflect model confidence, not calibrated truth.</strong> Compression, resizing, and unseen
          generators reduce accuracy.
        </>
      ),
    },
    {
      q: "Is my uploaded file stored.",
      a: (
        <>
          <strong>Uploaded media is removed once processing finishes</strong> (job results expire after 7 days). SHA-256,
          EXIF, Signature, and Hex tools stay on your device.
        </>
      ),
    },
    {
      q: "Which file types and sizes are supported.",
      a: `Images up to ${MEDIA.image.maxMb} MB (${MEDIA.image.formatsLabel}), audio up to ${MEDIA.audio.maxMb} MB (${MEDIA.audio.formatsLabel}), and video up to ${MEDIA.video.maxMb} MB (${MEDIA.video.formatsLabel}).`,
    },
    {
      q: "What do Authentic, Uncertain, and Manipulated mean.",
      a: `Fixed cut-offs on the highest check score: ≤ ${pct(BANDS.low)} is Authentic, ${pct(BANDS.low)}–${pct(BANDS.high)} is Uncertain, and ≥ ${pct(BANDS.high)} is Manipulated.`,
    },
    {
      q: "Can I use this commercially.",
      a: (
        <>
          <strong>No — non-commercial coursework only.</strong> {MODELS.image.id} is licensed CC BY-NC 3.0 and{" "}
          {MODELS.face.id} is restricted to research and education.
        </>
      ),
    },
  ];

  return (
    <section className="home-section" id="faq" aria-labelledby="faq-h">
      <div className="container split-faq">
        <div className="split-faq__sticky">
          <SectionHeader
            eyebrow="FAQ"
            headingId="faq-h"
            title="Questions, answered."
            lede="Straight answers from the model configuration and privacy behaviour."
          />
        </div>

        <div className="faq-list">
          {items.map((item) => (
            <div key={item.q} className="faq-item">
              <h3 className="faq-item__q">{item.q}</h3>
              <p className="faq-item__a">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Dark Contact / Get Started band matching Kwezy's closing white-card-on-ink section. */
export function GetStartedSection({ onOpenModal }: { onOpenModal: () => void }) {
  return (
    <section className="home-section home-section--dark" aria-labelledby="start-h">
      <div className="container get-started">
        <div>
          <SectionHeader
            eyebrow="Get started"
            headingId="start-h"
            title="Have a file you can't trust."
            lede="Sign in to choose your workspace role, or drop a file into the analyser above. No account is needed for a quick check."
          />
          {/* Placeholder: add verified project email or repository URL here if requested by repository maintainers. */}
          <p className="note" style={{ color: "var(--on-ink-soft)" }}>
            DA-IICT IT314 coursework project. Review model caveats and licence limits before sharing any verdict.
          </p>
        </div>

        <div className="mml-soft-card">
          <p className="mml-eyebrow">Actions</p>
          <h3 className="mml-row__title" style={{ marginBottom: 10 }}>
            Start an inspection.
          </h3>
          <p className="note">
            Verify an image, audio recording, or video directly in your browser session.
          </p>
          <div className="get-started__actions">
            <a className="mml-btn mml-btn--pill" href="#analyse">
              <SendIcon width={18} height={18} />
              <span>Analyse a file</span>
            </a>
            <button type="button" className="mml-btn mml-btn--secondary" onClick={onOpenModal}>
              Sign in
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
