import { expect, test } from "@playwright/test";
import {
  frameIn,
  openVideoScene,
  play,
  videoMessage,
  videoState,
} from "../video";

const LANDSCAPE = "Walkthrough of the new onboarding";

test("expand moves the same playing video into the lightbox and back", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.evaluate((element) => {
    (window as { inline?: Element | null }).inline =
      element.querySelector("video");
  });
  await frame.hover();
  await frame.locator("[data-video-expand]").click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator("[data-lightbox-header]")).toContainText(
    "onboarding-walkthrough.mp4"
  );
  const moved = await lightbox.evaluate(
    (element) =>
      element.querySelector("video") ===
      (window as { inline?: Element | null }).inline
  );
  expect(moved).toBe(true);
  expect((await videoState(lightbox))?.paused).toBe(false);
  await expect(lightbox.locator("[data-video-fullscreen]")).toHaveCount(1);
  await expect(lightbox.locator("[data-video-expand]")).toHaveCount(0);
  await expect(lightbox.locator("[data-lightbox-step]")).toHaveCount(0);
  const before = (await videoState(lightbox))?.currentTime ?? 0;
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  const back = await videoState(frame);
  expect(back?.paused).toBe(false);
  expect(back?.currentTime ?? 0).toBeGreaterThanOrEqual(before);
});

test("click and drag seek through a real clip without changing playback state", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.hover();
  await frame.locator("[data-video-expand]").click();
  const lightbox = page.locator("[data-lightbox]");
  const player = lightbox.locator("[data-video-player]");
  const video = player.locator("video");
  const surface = player.locator("[data-video-surface]");
  const scrub = player.getByRole("slider", { name: "Seek" });
  const time = () =>
    video.evaluate((element: HTMLVideoElement) =>
      element.seeking ? -1 : element.currentTime
    );
  const paused = () =>
    video.evaluate((element: HTMLVideoElement) => element.paused);

  await surface.click();
  await expect.poll(paused).toBe(true);
  await expect(scrub).toHaveAttribute("aria-valuemax", "20");
  await scrub.hover();
  const box = await scrub.boundingBox();
  if (box === null) {
    throw new Error("The seek bar should be on screen.");
  }
  const y = box.y + box.height / 2;
  const x = (fraction: number) => box.x + box.width * fraction;
  await page.mouse.move(x(0.815), y);
  await expect(scrub.locator("[data-media-seek-tooltip]")).toHaveText("0:16");
  await page.mouse.click(x(0.815), y);
  await expect.poll(time).toBeCloseTo(16, 0);
  expect(await paused()).toBe(true);

  await page.mouse.move(x(0.815), y);
  await page.mouse.down();
  await page.mouse.move(x(0.25), y, { steps: 8 });
  await expect.poll(time).toBeCloseTo(5, 0);
  await page.mouse.up();
  expect(await paused()).toBe(true);

  await surface.click();
  await expect.poll(paused).toBe(false);
  await page.mouse.click(x(0.65), y);
  await expect.poll(time).toBeGreaterThan(13.25);
  await page.mouse.move(x(0.65), y);
  await page.mouse.down();
  await page.mouse.move(x(0.35), y, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const position = await time();
      return position >= 6.9 && position < 9;
    })
    .toBe(true);
  await expect.poll(time).toBeGreaterThan(7.25);
  expect(await paused()).toBe(false);
  await surface.click();
  await expect.poll(paused).toBe(true);
});

test("pressing outside the video closes the lightbox, and nothing else does", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.hover();
  await frame.locator("[data-video-expand]").click();
  const lightbox = page.locator("[data-lightbox]");
  const stage = lightbox.locator("[data-lightbox-stage]");
  const player = lightbox.locator("[data-video-player]");
  await expect(player).toBeVisible();

  await player.locator("[data-video-surface]").click();
  await expect(lightbox).toBeVisible();

  await player.hover();
  const scrub = await player.locator("[data-video-scrub]").boundingBox();
  const stageBox = await stage.boundingBox();
  if (scrub === null || stageBox === null) {
    throw new Error("The scrub bar and stage should be on screen.");
  }
  await page.mouse.move(scrub.x + scrub.width / 2, scrub.y + scrub.height / 2);
  await page.mouse.down();
  await page.mouse.move(stageBox.x + 8, stageBox.y + stageBox.height - 8);
  await page.mouse.up();
  await expect(lightbox).toBeVisible();

  await player.hover();
  await player.locator("[data-video-speed]").click();
  await expect(page.getByRole("menuitem", { name: "2×" })).toBeVisible();
  await page.mouse.click(stageBox.x + 8, stageBox.y + 8);
  await expect(page.getByRole("menuitem", { name: "2×" })).toHaveCount(0);
  await expect(lightbox).toBeVisible();

  await lightbox.locator("[data-lightbox-header]").click({
    position: { x: 300, y: 10 },
  });
  await expect(lightbox).toBeVisible();

  await stage.click({ position: { x: 8, y: 8 } });
  await expect(lightbox).toHaveCount(0);
  await expect(frame).toBeVisible();
});

test("F opens the lightbox from a focused player", async ({ page }) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.locator("[data-video-surface]").focus();
  await page.keyboard.press("f");
  await expect(page.locator("[data-lightbox]")).toBeVisible();
});

test("fullscreen keeps the shared speed menu on screen; Esc leaves fullscreen first", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.hover();
  await frame.locator("[data-video-expand]").click();
  const lightbox = page.locator("[data-lightbox]");
  await lightbox.locator("[data-video-player]").hover();
  await lightbox.locator("[data-video-fullscreen]").click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.fullscreenElement?.hasAttribute("data-video-player")
      )
    )
    .toBe(true);
  await lightbox.locator("[data-video-player]").hover();
  await lightbox.locator("[data-video-speed]").click();
  const item = page.getByRole("menuitem", { name: "2×" });
  await expect(item).toBeVisible();
  const reachable = await item.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2
    );
    return (
      document.fullscreenElement?.contains(element) === true &&
      hit !== null &&
      element.contains(hit)
    );
  });
  expect(reachable).toBe(true);
  await item.click();
  await expect.poll(async () => (await videoState(lightbox))?.rate).toBe(2);
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement === null))
    .toBe(true);
  await expect(lightbox).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
});

test("grid tiles open the lightbox at that item and step through every file", async ({
  page,
}) => {
  await openVideoScene(page);
  const grid = videoMessage(page, "All five takes");
  await grid.scrollIntoViewIfNeeded();
  const tiles = grid.locator("[data-video-tile]");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.nth(3)).toContainText("+1");
  await expect(tiles.first().locator("[data-video-duration]")).toHaveText(
    "0:20"
  );
  await expect(grid.locator("video")).toHaveCount(0);
  await tiles.nth(1).locator("button").click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox).toContainText("2 of 5");
  await expect
    .poll(async () => (await videoState(lightbox))?.paused)
    .toBe(false);
  await page.keyboard.press("ArrowRight");
  await expect(lightbox).toContainText("3 of 5");
  await lightbox.locator('[data-lightbox-step="next"]').click();
  await lightbox.locator('[data-lightbox-step="next"]').click();
  await expect(lightbox).toContainText("5 of 5");
  await expect(lightbox.locator('[data-lightbox-step="next"]')).toHaveCount(0);
  await lightbox.locator("[data-video-surface]").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox).toContainText("5 of 5");
  await lightbox.getByRole("button", { name: "Close" }).click();
  await expect(lightbox).toHaveCount(0);
});

test("mixed grids open images in the lightbox too", async ({ page }) => {
  await openVideoScene(page);
  const grid = videoMessage(page, "Three takes and the storyboard");
  await grid.scrollIntoViewIfNeeded();
  await grid.getByRole("button", { name: "Open storyboard.jpg" }).click();
  const lightbox = page.locator("[data-lightbox]");
  await expect(lightbox).toContainText("3 of 3");
  await expect(lightbox.locator("img")).toBeVisible();
  await lightbox.locator("[data-lightbox-media]").click();
  await expect(lightbox).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(lightbox).toContainText("2 of 3");
  await lightbox.locator('[data-lightbox-step="previous"]').click();
  await expect(lightbox).toContainText("1 of 3");
  await lightbox
    .locator("[data-lightbox-stage]")
    .click({ position: { x: 8, y: 8 } });
  await expect(lightbox).toHaveCount(0);
});

test("the thread pane plays the same player in its narrow column", async ({
  page,
}) => {
  await openVideoScene(page);
  const root = videoMessage(page, "Found the scroll bug");
  await root.scrollIntoViewIfNeeded();
  await root.getByText("1 reply").click();
  const pane = page
    .locator("[data-message]", { hasText: "Here's the repro" })
    .last();
  const frame = frameIn(pane);
  await expect(frame).toBeVisible();
  const width = (await frame.boundingBox())?.width ?? 0;
  expect(width).toBeLessThanOrEqual(480);
  await play(frame);
  expect((await videoState(frame))?.paused).toBe(false);
});

test("the file preview uses the same player, without autoplay", async ({
  page,
}) => {
  await openVideoScene(page);
  await page.getByText("Files", { exact: true }).first().click();
  await page.getByText("onboarding-walkthrough.mp4").first().click();
  const player = page.locator("[data-video-player]");
  await expect(player).toHaveCount(1);
  await expect(page.locator("video[controls]")).toHaveCount(0);
  expect((await videoState(player))?.paused).toBe(true);
  await player.locator("[data-video-surface]").click();
  await expect
    .poll(async () => (await videoState(player))?.currentTime ?? 0)
    .toBeGreaterThan(0.3);
});
