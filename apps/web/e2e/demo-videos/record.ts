import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Browser } from "@playwright/test";
import { startCapture } from "./capture";
import { resetDemo } from "./demo-stack";
import { Director } from "./director";
import { type Encoder, encode } from "./encode";
import { type Look, openSession, VIEWPORT } from "./session";
import type { Storyboard } from "./steps";

export interface RecordOptions extends Look {
  readonly fps: number;
  readonly out: string;
  readonly reset: boolean;
}

const LEAD_IN_MS = 500;

export const recordStoryboard = async (
  browser: Browser,
  encoder: Encoder,
  storyboard: Storyboard,
  options: RecordOptions
) => {
  if (options.reset) {
    resetDemo();
  }
  const page = await openSession(browser, options);
  await storyboard.prepare?.(page);
  const director = new Director(page, storyboard.name);
  await director.quiet();
  const frames = join(options.out, ".frames", storyboard.name);
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  const capture = await startCapture(page, frames, {
    width: VIEWPORT.width * options.scale,
    height: VIEWPORT.height * options.scale,
  });
  await director.park();
  await director.hold(LEAD_IN_MS);
  const start = capture.mark();
  try {
    for (const step of storyboard.steps) {
      await step(director);
    }
  } finally {
    const end = capture.mark();
    const captured = await capture.stop();
    await page.context().close();
    const theme = options.dark ? "-dark" : "";
    const file = join(
      options.out,
      `${storyboard.name}${theme}.${encoder.extension}`
    );
    const seconds = await encode(
      encoder,
      captured,
      { start, end, fps: options.fps },
      file
    );
    await rm(frames, { recursive: true, force: true });
    console.log(
      `${storyboard.name}: ${file} (${seconds.toFixed(1)}s, ${captured.length} frames)`
    );
  }
};
