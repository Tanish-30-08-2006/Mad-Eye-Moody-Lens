import { useRef, useState } from "react";
import type { AnalysisResult, FaceTrack } from "../api/client";
import { FRAME_FLAG_THRESHOLD } from "../config/models";
import { useObjectUrl } from "../hooks/useObjectUrl";

/**
 * Video evidence viewer (Sprint 3, F2 video + A7 face tracks).
 *
 * The user's own video plays here (the server keeps no media). Below it, one marker per
 * sampled frame that had a face: filled square + percentage when the face score reached the
 * flag threshold, outline otherwise (shape + text, not colour alone). Clicking a marker
 * jumps the video to that frame and pauses, so the user can look at what the model saw.
 *
 * When the server followed more than one face (details.tracks, API 1.3), each face gets its
 * own lane on the same time axis, so a single swapped face among real ones stands out.
 * With one face the lane would repeat the strip above, so it is not drawn.
 */

const fmt = (t: number) => `${t.toFixed(1)} s`;
const pct = (p: number) => Math.round(p * 100);

interface Mark {
  time: number;
  p: number;
}

interface Active extends Mark {
  /** "Frame" for the overall strip, "Face n" for a track lane. */
  who: string;
}

interface StripProps {
  marks: Mark[];
  who: string;
  duration: number;
  active: Active | null;
  canShow: boolean;
  onPick: (a: Active) => void;
}

function Strip({ marks, who, duration, active, canShow, onPick }: StripProps) {
  const subject = who === "Frame" ? "face score" : "score";
  return (
    <ol className="vev__strip" style={{ position: "relative" }}>
      {marks.map((m, i) => {
        const hot = m.p >= FRAME_FLAG_THRESHOLD;
        const isActive = active !== null && active.who === who && active.time === m.time;
        return (
          <li key={i} style={{ left: `${(m.time / duration) * 100}%` }}>
            <button
              type="button"
              className={`vev__frame${hot ? " is-hot" : ""}${isActive ? " is-active" : ""}`}
              onClick={() => onPick({ ...m, who })}
              aria-pressed={isActive}
              aria-label={`${who} at ${fmt(m.time)}: ${subject} ${pct(m.p)} percent${hot ? ", flagged" : ""}${
                canShow ? ". Show this frame." : ""
              }`}
              title={`${fmt(m.time)} · ${pct(m.p)}%`}
            >
              <span className="vev__mark" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function TrackLanes(props: { tracks: FaceTrack[] } & Omit<StripProps, "marks" | "who">) {
  const { tracks, ...strip } = props;
  return (
    <div className="vev__tracks">
      <span className="label">Faces followed across frames · {tracks.length} faces</span>
      {tracks.map((t) => (
        <div className="vev__lane" key={t.track_id}>
          <div className="vev__lane-head">
            <span className="vev__lane-name">Face {t.track_id}</span>
            <span className="vev__lane-stats">
              {t.frames} frames · mean {pct(t.mean)}% · max {pct(t.max)}%
            </span>
          </div>
          <Strip
            {...strip}
            who={`Face ${t.track_id}`}
            marks={t.points.map((pt) => ({ time: pt.time_s, p: pt.fake_probability }))}
          />
        </div>
      ))}
    </div>
  );
}

interface Props {
  result: AnalysisResult;
  file: File | null;
}

export function VideoEvidenceViewer({ result, file }: Props) {
  const url = useObjectUrl(file);
  const video = useRef<HTMLVideoElement>(null);
  const lastFrame = Math.max(0.1, ...result.segments.map((s) => s.end));
  // The axis covers the whole video, and never less than the last sampled frame.
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const duration = Math.max(lastFrame, videoDuration);
  const [active, setActive] = useState<Active | null>(null);

  if (result.segments.length === 0) return null;
  const flagged = result.segments.filter((s) => s.fake_probability >= FRAME_FLAG_THRESHOLD).length;
  const tracks = result.details?.tracks ?? [];

  const pick = (a: Active) => {
    setActive(a);
    const v = video.current;
    if (v) {
      v.pause();
      v.currentTime = a.time;
    }
  };

  const strip = { duration, active, canShow: Boolean(url), onPick: pick };

  return (
    <section className="vev" aria-labelledby={`vev-${result.analysis_id}`}>
      <div className="heatmaps__head">
        <span className="label" id={`vev-${result.analysis_id}`}>
          Sampled frames · click a frame to see it
        </span>
        <span className="label">
          {flagged} of {result.segments.length} at or above {Math.round(FRAME_FLAG_THRESHOLD * 100)}%
        </span>
      </div>

      {url && (
        <video
          ref={video}
          src={url}
          controls
          muted
          preload="metadata"
          className="vev__player"
          onLoadedMetadata={(e) => setVideoDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        />
      )}

      <Strip {...strip} who="Frame" marks={result.segments.map((s) => ({ time: s.start, p: s.fake_probability }))} />
      <div className="vev__axis label" aria-hidden="true">
        <span>0 s</span>
        <span>{fmt(duration)}</span>
      </div>

      {tracks.length > 1 && <TrackLanes {...strip} tracks={tracks} />}

      {active !== null && (
        <p className="note">
          {active.who} at {fmt(active.time)}: {active.who === "Frame" ? "face score" : "score"} {pct(active.p)}%.
          {!url && " The original video is not kept, so it can't be shown here."}
        </p>
      )}
      {!url && active === null && (
        <p className="note">The original video is not kept, so only the frame markers are shown.</p>
      )}
    </section>
  );
}
