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
  readonly tiny?: string;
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

/* Slack's thumb_tiny for each busy size, encoded from the generated test pattern. */
const BUSY_SIZES = [
  [
    1600,
    1200,
    "AwAkADCAYHarVVatVzyHjPs/MtZ4rF71tdqxScnpXRgvtfL9RSLVWqqCrYrokLGfZ+ZRq1VWrVefIrGfZ+Za7Vi9TW12rGX71dGC+18v1FIsgVZwKgqxW8mRipPT5lGrVFFcEjTGfZ+f6FrtWL3oorowX2vl+opFoVaoorokLGfZ+Z//2Q==",
  ],
  [
    1200,
    1600,
    "AwAwACSOLG8Vch/iqlF/rBV2HvXLUHW/jL0/zKF5/wAfT/hU0X3xUV5/x8t+FSxffFelH+HH0Gvgn6FiiiioPOKcX+sFXYP4qpRf6wVdg/irgqHoV/4y9P8AMoXn/H0/4VNF98VDef8AH034VPEPnFelH+HH0Gvhl6E2RRS0VB5+hTi/1gq7B/FVKL/WCrsH8VcFQ76/8Zen+ZRuv+PtvwqeP74qvef8fTfhU8Z+cV6MV+7j6Ba8ZehPRRRUnnn/2Q==",
  ],
  [
    2400,
    1350,
    "AwAbADCAcVaqrVqueQ8Z9n5/oWu1Yp4NbXasWujBfa+X6ikWqtVVqzzXRIWM+z8/0KVWqq1arz5FYz7Pz/Qtdqxl+9Wz2rF710YL7Xy/UUi5xViqtWq3kicWrW+Z/9k=",
  ],
  [
    800,
    600,
    "AwAkADCBQAeRn8at8dqqVarnmPFpK3zLIII4rGraIBFYxIJ6AH2rowX2vl+pMrlmrVVAfUVbHSuiQYz7PzKNWqq1arz5FYz7PzLXasXvW12rGX71dGC+18v1FIs4NWNo+h9qgqzW8tScVJ6FGrVFFcEi8Z9n5/oWu1YveiiujBfa+X6ikWqtdqKK6JCxn2fmf//Z",
  ],
] as const;

export const busyImages = (count: number) => {
  mkdirSync(DIR, { recursive: true });
  return Array.from({ length: count }, (_, index) => {
    const [width, height, tiny] =
      BUSY_SIZES[index % BUSY_SIZES.length] ?? BUSY_SIZES[0];
    return {
      ...image(`busy-${String(index + 1).padStart(2, "0")}.jpg`, width, height),
      tiny,
    };
  });
};
