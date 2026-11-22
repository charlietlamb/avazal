import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

const SIDE = 64;

test("an uploaded New tab background shows in the desktop app", async ({
  browser,
}) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    await window.goto("app://avazal/calendar");
    await window.keyboard.press("Meta+t");
    await expect(window.locator('[data-design="new-tab"]')).toBeVisible();
    const png = await window.evaluate(async (side) => {
      const canvas = new OffscreenCanvas(side, side);
      const context = canvas.getContext("2d");
      if (context) {
        context.fillStyle = "#3b82f6";
        context.fillRect(0, 0, side, side);
      }
      const blob = await canvas.convertToBlob({ type: "image/png" });
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, SIDE);
    await window.getByLabel("Upload background").setInputFiles({
      name: "bg.png",
      mimeType: "image/png",
      buffer: Buffer.from(png),
    });
    const image = window.locator('[data-design="new-tab-backdrop"] img');
    await expect(image).toBeVisible();
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.naturalWidth)
      )
      .toBeGreaterThan(0);
  } finally {
    await desktop.app.close();
  }
});
