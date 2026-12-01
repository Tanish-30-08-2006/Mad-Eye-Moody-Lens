import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MediaType, Segment } from "../api/client";
import { BANDS, FRAME_FLAG_THRESHOLD } from "../config/models";

const TICK = { fontFamily: "IBM Plex Mono, monospace", fontSize: 10, fill: "#6b6b6b" };

interface Props {
  segments: Segment[];
  mediaType: MediaType;
}

/**
 * Audio: one point per 4 s window (step line, x = window start).
 * Video: one point per sampled frame that contained a face (x = frame time).
 * The shaded band is the backend's "uncertain" zone.
 */
export function SegmentChart({ segments, mediaType }: Props) {
  const data = segments.map((s) => ({
    t: Number(s.start.toFixed(2)),
    end: Number(s.end.toFixed(2)),
    p: Math.round(s.fake_probability * 1000) / 10,
  }));

  return (
    <div
      className="chart-wrap"
      role="img"
      aria-label={`Manipulation probability over time across ${segments.length} ${
        mediaType === "audio" ? "audio windows" : "video frames"
      }`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: -12 }}>
          <CartesianGrid stroke="#dcdcd6" vertical={false} />
          <ReferenceArea y1={BANDS.low * 100} y2={BANDS.high * 100} fill="#7c5c12" fillOpacity={0.08} />
          {mediaType === "video" && (
            <ReferenceLine y={FRAME_FLAG_THRESHOLD * 100} stroke="#0d0d12" strokeOpacity={0.35} strokeDasharray="4 4" />
          )}
          <XAxis
            dataKey="t"
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={TICK}
            tickLine={false}
            axisLine={{ stroke: "#dcdcd6" }}
            unit="s"
          />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={TICK} tickLine={false} axisLine={false} unit="%" />
          <Tooltip
            cursor={{ stroke: "#0d0d12", strokeOpacity: 0.2 }}
            contentStyle={{
              background: "#ffffff",
              border: "1px solid #dcdcd6",
              borderRadius: 2,
              fontFamily: "IBM Plex Mono, monospace",
              fontSize: 11,
            }}
            labelFormatter={(t: number) => (mediaType === "audio" ? `Window from ${t}s` : `Frame at ${t}s`)}
            formatter={(v: number) => [`${v}%`, "Fake probability"]}
          />
          <Line
            type={mediaType === "audio" ? "stepAfter" : "linear"}
            dataKey="p"
            stroke="#0a33b5"
            strokeWidth={1.75}
            dot={mediaType === "video" ? { r: 2, fill: "#0a33b5", strokeWidth: 0 } : false}
            activeDot={{ r: 4, fill: "#0a33b5", stroke: "#f4f4f1", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
