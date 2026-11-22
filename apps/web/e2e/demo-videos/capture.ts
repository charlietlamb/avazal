import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";

export interface Frame {
  readonly at: number;
  readonly file: string;
}

export interface Capture {
  readonly mark: () => number;
  readonly stop: () => Promise<readonly Frame[]>;
}

const JPEG_QUALITY = 94;

export const startCapture = async (
  page: Page,
  dir: string,
  size: { readonly width: number; readonly height: number }
): Promise<Capture> => {
  const cdp = await page.context().newCDPSession(page);
  const frames: Frame[] = [];
  const writes: Promise<void>[] = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => undefined);
    const file = join(dir, `${String(frames.length).padStart(6, "0")}.jpg`);
    frames.push({ at: metadata.timestamp ?? Date.now() / 1000, file });
    writes.push(writeFile(file, data, "base64"));
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: JPEG_QUALITY,
    maxWidth: size.width,
    maxHeight: size.height,
    everyNthFrame: 1,
  });
  return {
    mark: () => Date.now() / 1000,
    stop: async () => {
      await cdp.send("Page.stopScreencast");
      await Promise.all(writes);
      await cdp.detach();
      return frames;
    },
  };
};
