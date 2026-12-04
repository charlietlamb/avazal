import type { BrowserContext } from "@playwright/test";

const API_MS = Number(process.env.PERF_API_MS ?? 0);
const IMAGE_MS = Number(process.env.PERF_IMAGE_MS ?? 0);

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const after = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export const stubLatency = async (context: BrowserContext) => {
  if (API_MS > 0) {
    await context.route("**/v1/mail/threads**", async (route) => {
      await after(API_MS);
      await route.continue();
    });
  }
  if (IMAGE_MS > 0) {
    await context.route("**/v1/mail/image/**", async (route) => {
      await after(IMAGE_MS);
      await route.fulfill({ body: PIXEL, contentType: "image/png" });
    });
  }
};
