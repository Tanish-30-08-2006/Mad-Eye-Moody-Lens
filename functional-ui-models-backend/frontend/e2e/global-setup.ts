import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Synthetic media for the end-to-end run, made with ffmpeg's test sources at start-up.
 * Nothing is committed: no real faces or voices (privacy rules), and no binary blobs in git.
 * The stub detectors score by type, not content, so a test pattern is enough.
 */

export const FIXTURES = fileURLToPath(new URL("./.fixtures/", import.meta.url));

function ffmpeg(args: string[]): void {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
}

export default function globalSetup(): void {
  mkdirSync(FIXTURES, { recursive: true });
  ffmpeg(["-f", "lavfi", "-i", "testsrc2=size=320x240", "-frames:v", "1", `${FIXTURES}image.png`]);
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=5:sample_rate=16000", "-ac", "1", `${FIXTURES}audio.wav`]);
  ffmpeg([
    "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=12:duration=3",
    "-f", "lavfi", "-i", "sine=frequency=330:duration=3:sample_rate=16000",
    "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", `${FIXTURES}video.mp4`,
  ]); // prettier-ignore
  // Not an image at all, named like one: the server must sniff the bytes, not trust the name (415).
  writeFileSync(`${FIXTURES}not-an-image.png`, "this is plain text, not a PNG\n");
}
