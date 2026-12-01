/**
 * npm run demo:video - makes the README's demo video, start to finish:
 *
 * 1. Playwright records the real app (TEST project, made-up data, effects layer)
 *    and notes when each scene starts and ends (tests/e2e/demo.video.ts).
 * 2. ffmpeg cuts the scenes out (dropping page loads in between), speeds up the
 *    slower one, joins them with short crossfades and writes:
 *      docs/media/demo.mp4  - H.264, plays inside a GitHub README
 *      docs/media/demo.gif  - small looping preview
 *
 * Needs ffmpeg on the PATH (a dev-only tool, not a project dependency).
 * Stop your own `npm run dev` first: Playwright starts its own copy of the app.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";

type Marks = Record<string, number>;

/** The scenes in order, and how fast each one plays (1 = real time). */
const SCENES: { name: string; speed: number }[] = [
  { name: "title", speed: 1 },
  { name: "board", speed: 1 },
  { name: "drag", speed: 1 },
  { name: "card", speed: 1.4 },
  { name: "list", speed: 1 },
  { name: "activity", speed: 1 },
  { name: "end", speed: 1 },
];
const FADE = 0.35; // seconds of crossfade between scenes
const OUT_DIR = "docs/media";

// 1. Record. One fixed command line (no user input), run through the shell so npx works on Windows too.
const recording = spawnSync("npx playwright test --project=demo", { stdio: "inherit", shell: true });
if (recording.status !== 0) throw new Error("recording the demo failed");
const { raw, marks } = JSON.parse(readFileSync("test-results/demo/scenes.json", "utf8")) as {
  raw: string;
  marks: Marks;
};

// 2. Cut, speed, crossfade.
const parts: string[] = [];
const durations: number[] = [];
SCENES.forEach(({ name, speed }, i) => {
  const start = marks[`${name}:start`];
  const end = marks[`${name}:end`];
  if (start === undefined || end === undefined) throw new Error(`scene "${name}" has no marks`);
  durations.push((end - start) / speed);
  parts.push(`[0:v]trim=start=${start}:end=${end},setpts=(PTS-STARTPTS)/${speed},fps=30,format=yuv420p[s${i}]`);
});

let previous = "s0";
let elapsed = durations[0] ?? 0;
for (let i = 1; i < SCENES.length; i++) {
  const label = i === SCENES.length - 1 ? "out" : `x${i}`;
  // Each crossfade starts FADE seconds before the joined clip so far ends.
  const offset = (elapsed - FADE).toFixed(3);
  parts.push(`[${previous}][s${i}]xfade=transition=fade:duration=${FADE}:offset=${offset}[${label}]`);
  elapsed = elapsed - FADE + (durations[i] ?? 0);
  previous = label;
}

mkdirSync(OUT_DIR, { recursive: true });
const mp4 = `${OUT_DIR}/demo.mp4`;
const gif = `${OUT_DIR}/demo.gif`;
execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-y",
  "-i",
  raw,
  "-filter_complex",
  parts.join(";"),
  "-map",
  "[out]",
  "-c:v",
  "libx264",
  "-preset",
  "slow",
  "-crf",
  "20",
  "-pix_fmt",
  "yuv420p",
  "-movflags",
  "+faststart",
  mp4,
]);

// 3. GIF preview: fewer frames, smaller, with a palette made for this video.
execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-y",
  "-i",
  mp4,
  "-vf",
  "fps=12,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
  gif,
]);

const size = (file: string) => `${(statSync(file).size / 1024 / 1024).toFixed(1)} MB`;
console.log(`\nDemo video: ${mp4} (${elapsed.toFixed(1)} s, ${size(mp4)}), preview: ${gif} (${size(gif)})`);
