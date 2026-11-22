import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import type { Frame } from "./capture";

export interface Encoder {
  readonly args: (fps: number, out: string) => readonly string[];
  readonly bin: string;
  readonly extension: "mp4" | "webm";
}

const INPUT = (fps: number) => [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "image2pipe",
  "-c:v",
  "mjpeg",
  "-framerate",
  String(fps),
  "-i",
  "pipe:0",
];

const h264 = (bin: string): Encoder => ({
  bin,
  extension: "mp4",
  args: (fps, out) => [
    ...INPUT(fps),
    "-vf",
    "format=yuv420p",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "16",
    "-profile:v",
    "high",
    "-movflags",
    "+faststart",
    out,
  ],
});

const vp8 = (bin: string): Encoder => ({
  bin,
  extension: "webm",
  args: (fps, out) => [
    ...INPUT(fps),
    "-c:v",
    "vp8",
    "-qmin",
    "0",
    "-qmax",
    "24",
    "-crf",
    "8",
    "-b:v",
    "12M",
    "-deadline",
    "good",
    out,
  ],
});

const run = (command: string, args: readonly string[]) =>
  spawnSync(command, args, { encoding: "utf8", stdio: "pipe" });

const hasH264 = () => {
  const result = run("ffmpeg", ["-hide_banner", "-encoders"]);
  return result.status === 0 && result.stdout.includes("libx264");
};

const installFfmpeg = () => {
  if (platform() === "darwin") {
    run("brew", ["install", "ffmpeg"]);
    return;
  }
  const root = process.getuid?.() === 0;
  const apt = root ? ["apt-get"] : ["sudo", "-n", "apt-get"];
  const [command = "apt-get", ...prefix] = apt;
  run(command, [...prefix, "update", "-qq"]);
  run(command, [...prefix, "install", "-y", "-qq", "ffmpeg"]);
};

const browserCaches = () =>
  [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), ".cache", "ms-playwright"),
    join(homedir(), "Library", "Caches", "ms-playwright"),
  ].filter((dir): dir is string => dir !== undefined && existsSync(dir));

const playwrightFfmpeg = () =>
  browserCaches()
    .flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.startsWith("ffmpeg"))
        .flatMap((name) =>
          readdirSync(join(dir, name))
            .filter((file) => file.startsWith("ffmpeg"))
            .map((file) => join(dir, name, file))
        )
    )
    .at(0);

export const resolveEncoder = (): Encoder => {
  if (!hasH264()) {
    console.log("ffmpeg with H.264 not found; installing it");
    installFfmpeg();
  }
  if (hasH264()) {
    return h264("ffmpeg");
  }
  if (playwrightFfmpeg() === undefined) {
    run("bunx", ["playwright", "install", "ffmpeg"]);
  }
  const bundled = playwrightFfmpeg();
  if (bundled === undefined) {
    throw new Error("no ffmpeg available; install ffmpeg and rerun");
  }
  console.log("falling back to WebM with Playwright's ffmpeg");
  return vp8(bundled);
};

const frameAt = (frames: readonly Frame[], time: number, from: number) => {
  let index = from;
  while (index + 1 < frames.length && (frames[index + 1]?.at ?? 0) <= time) {
    index += 1;
  }
  return index;
};

export interface Cut {
  readonly end: number;
  readonly fps: number;
  readonly start: number;
}

export const encode = async (
  encoder: Encoder,
  frames: readonly Frame[],
  { start, end, fps }: Cut,
  out: string
) => {
  if (frames.length === 0) {
    throw new Error("no frames were captured");
  }
  const ffmpeg = spawn(encoder.bin, encoder.args(fps, out), {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const exited = once(ffmpeg, "close");
  const ticks = Math.max(1, Math.round((end - start) * fps));
  let index = 0;
  let shown = -1;
  let bytes = Buffer.alloc(0);
  for (let tick = 0; tick < ticks; tick += 1) {
    index = frameAt(frames, start + tick / fps, index);
    if (index !== shown) {
      bytes = await readFile(frames[index]?.file ?? "");
      shown = index;
    }
    if (!ffmpeg.stdin.write(bytes)) {
      await once(ffmpeg.stdin, "drain");
    }
  }
  ffmpeg.stdin.end();
  const [code] = await exited;
  if (code !== 0) {
    throw new Error(`ffmpeg exited with ${code}`);
  }
  return ticks / fps;
};
