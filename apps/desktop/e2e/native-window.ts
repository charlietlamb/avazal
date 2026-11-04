import { execFileSync } from "node:child_process";
import type { Desktop } from "./desktop";

const captureWindow = async (desktop: Desktop, path: string) => {
  if (process.platform === "darwin") {
    const source = await desktop.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getMediaSourceId()
    );
    const id = source?.split(":")[1];
    if (id === undefined) {
      throw new Error("QA window is not available for native capture");
    }
    execFileSync("screencapture", ["-x", "-o", "-l", id, path]);
    return;
  }
  const bounds = await desktop.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.getContentBounds()
  );
  if (bounds === undefined) {
    throw new Error("QA window is not available for native capture");
  }
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-f",
    "x11grab",
    "-video_size",
    `${bounds.width}x${bounds.height}`,
    "-i",
    `${process.env.DISPLAY}+${bounds.x},${bounds.y}`,
    "-frames:v",
    "1",
    "-y",
    path,
  ]);
};

export async function captureNativeWindow(
  desktop: Desktop,
  path: string,
  points: readonly { readonly x: number; readonly y: number }[]
) {
  await desktop.window.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !==
            Number.POSITIVE_INFINITY
        )
        .map((animation) => animation.finished.catch(() => undefined))
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });
  await captureWindow(desktop, path);
  const width = await desktop.window.evaluate(() => innerWidth);
  return desktop.app.evaluate(
    ({ nativeImage }, request) => {
      const image = nativeImage.createFromPath(request.path);
      const size = image.getSize();
      const bitmap = image.toBitmap();
      const scale = size.width / request.width;
      return request.points.map(({ x, y }) => {
        const offset =
          (Math.floor(y * scale) * size.width + Math.floor(x * scale)) * 4;
        return [
          bitmap[offset + 2],
          bitmap[offset + 1],
          bitmap[offset],
          bitmap[offset + 3],
        ];
      });
    },
    { path, points, width }
  );
}
