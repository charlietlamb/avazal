import { expect, test } from "@playwright/test";
import { launchDesktop } from "../desktop";

const SCENE = "/dev/chat?conversation=chcv_c0video";

test("the chat video player plays, expands and goes full screen in Electron", async () => {
  const webUrl = process.env.E2E_WEB_URL;
  test.skip(webUrl === undefined, "Needs the e2e web stack");
  const desktop = await launchDesktop();
  try {
    const { window } = desktop;
    await window.goto(`${webUrl}${SCENE}`);
    await window.waitForFunction(
      () => {
        const poster = document.querySelector("[data-video-poster] button");
        return (
          poster !== null &&
          Object.keys(poster).some((key) => key.startsWith("__react"))
        );
      },
      null,
      { timeout: 60_000 }
    );
    const frame = window
      .locator("[data-message]", {
        hasText: "Walkthrough of the new onboarding",
      })
      .locator("[data-video-frame]")
      .first();
    await frame.locator("[data-video-poster] button").first().click();
    const time = () =>
      frame.evaluate(
        (element) => element.querySelector("video")?.currentTime ?? 0
      );
    await expect.poll(time).toBeGreaterThan(0.3);
    await frame.locator("[data-video-surface]").focus();
    await window.keyboard.press("k");
    await expect
      .poll(() =>
        frame.evaluate((element) => element.querySelector("video")?.paused)
      )
      .toBe(true);
    await window.keyboard.press("f");
    const lightbox = window.locator("[data-lightbox]");
    await expect(lightbox).toBeVisible();
    await lightbox.locator("[data-video-player]").hover();
    await lightbox.locator("[data-video-fullscreen]").click();
    await expect
      .poll(() =>
        window.evaluate(
          () =>
            document.fullscreenElement?.hasAttribute("data-video-player") ??
            false
        )
      )
      .toBe(true);
    await lightbox.locator("[data-video-player]").hover();
    await lightbox.locator("[data-video-speed]").click();
    await window.getByRole("menuitem", { name: "1.25×" }).click();
    await expect
      .poll(() =>
        lightbox.evaluate(
          (element) => element.querySelector("video")?.playbackRate
        )
      )
      .toBe(1.25);
    await window.keyboard.press("Escape");
    await expect
      .poll(() => window.evaluate(() => document.fullscreenElement === null))
      .toBe(true);
    await expect(lightbox).toBeVisible();
    await window.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
  } finally {
    await desktop.app.close();
  }
});
