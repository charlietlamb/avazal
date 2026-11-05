import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface MediaFixture {
  readonly height: number;
  readonly kind: "image" | "video";
  readonly mimeType: string;
  readonly name: string;
  readonly path: string;
  readonly thumb: {
    readonly height: number;
    readonly path: string;
    readonly width: number;
  };
  readonly width: number;
}

const DIR = process.env.PERF_MEDIA_DIR ?? join(tmpdir(), "avazal-perf-media");

const ffmpeg = (args: readonly string[]) =>
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args]);

const NOISE = "noise=alls=40:allf=t";

const image = (name: string, width: number, height: number): MediaFixture => {
  const path = join(DIR, name);
  const thumbPath = join(DIR, `${name}.thumb.jpg`);
  const thumbHeight = Math.round((480 * height) / width);
  if (!existsSync(path)) {
    ffmpeg([
      ...["-f", "lavfi", "-i", `testsrc2=size=${width}x${height}:rate=1`],
      ...["-vf", NOISE, "-frames:v", "1", "-q:v", "2", path],
    ]);
    ffmpeg(["-i", path, "-vf", `scale=480:${thumbHeight}`, thumbPath]);
  }
  return {
    kind: "image",
    mimeType: "image/jpeg",
    name,
    path,
    width,
    height,
    thumb: { path: thumbPath, width: 480, height: thumbHeight },
  };
};

const video = (
  name: string,
  width: number,
  height: number,
  seconds: number,
  bitrate: string
): MediaFixture => {
  const path = join(DIR, name);
  const thumbPath = join(DIR, `${name}.thumb.jpg`);
  if (!existsSync(path)) {
    ffmpeg([
      ...["-f", "lavfi", "-i", `testsrc2=size=${width}x${height}:rate=30`],
      ...["-t", String(seconds), "-vf", NOISE, "-c:v", "libx264"],
      ...["-b:v", bitrate, "-maxrate", bitrate, "-bufsize", bitrate],
      ...["-pix_fmt", "yuv420p", "-movflags", "+faststart", path],
    ]);
    ffmpeg(["-i", path, "-frames:v", "1", "-vf", "scale=640:-2", thumbPath]);
  }
  return {
    kind: "video",
    mimeType: "video/mp4",
    name,
    path,
    width,
    height,
    thumb: {
      path: thumbPath,
      width: 640,
      height: Math.round((640 * height) / width),
    },
  };
};

export const mediaFixtures = () => {
  mkdirSync(DIR, { recursive: true });
  return [
    image("small-photo.jpg", 1200, 900),
    image("large-photo.jpg", 4032, 3024),
    video("short-clip.mp4", 1280, 720, 10, "2M"),
    video("long-clip.mp4", 1920, 1080, 120, "4M"),
  ];
};

const BUSY_SIZES = [
  [1600, 1200],
  [1200, 1600],
  [2400, 1350],
  [800, 600],
] as const;

export const busyImages = (count: number) => {
  mkdirSync(DIR, { recursive: true });
  return Array.from({ length: count }, (_, index) => {
    const [width, height] = BUSY_SIZES[index % BUSY_SIZES.length] ?? [800, 600];
    return image(
      `busy-${String(index + 1).padStart(2, "0")}.jpg`,
      width,
      height
    );
  });
};
