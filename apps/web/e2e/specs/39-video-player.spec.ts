import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";
import {
  boxOf,
  frameIn,
  openVideoScene,
  play,
  videoMessage,
  videoState,
  waitForHydration,
} from "../video";

const LANDSCAPE = "Walkthrough of the new onboarding";
const PORTRAIT = "Repro on my phone";
const SPOKEN_POSITION = /seconds of 20 seconds/;
const DOWNLOAD = /download=1/;
const CURRENT_TIME_ONLY = /^0:\d\d$/;
const LANDSCAPE_FILE = fileURLToPath(
  new URL("../../public/dev/video/landscape.mp4", import.meta.url)
);

test("posters load no player and no video bytes until pressed", async ({
  page,
}) => {
  const videoRequests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.includes(".mp4") || url.includes("components/video-player")) {
      videoRequests.push(request.url());
    }
  });
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await expect(frame.locator("video")).toHaveCount(0);
  await expect(frame.locator("[data-video-duration]")).toHaveText("0:20");
  expect(videoRequests).toEqual([]);
  expect(await boxOf(frame)).toEqual({ width: 480, height: 270 });
  expect(await boxOf(frameIn(videoMessage(page, PORTRAIT)))).toEqual({
    width: 203,
    height: 360,
  });
});

test("pressing plays in place without moving anything", async ({ page }) => {
  await recordShifts(page);
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await frame.scrollIntoViewIfNeeded();
  await settle(page);
  await page.evaluate(() => {
    (window as { __shifts?: unknown[] }).__shifts = [];
  });
  const before = await boxOf(frame);
  await play(frame);
  await frame.hover();
  await page.waitForTimeout(300);
  expect(await boxOf(frame)).toEqual(before);
  await expect(frame.locator("[data-video-duration]")).toHaveCount(0);
  await expect(frame.locator("[data-video-bar]")).toHaveCSS("opacity", "1");
  const shifts = await takeShifts(page);
  expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
});

test("press, K and Space pause and resume; the scrub seeks", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.locator("[data-video-surface]").click();
  await expect.poll(async () => (await videoState(frame))?.paused).toBe(true);
  await page.keyboard.press("k");
  await expect.poll(async () => (await videoState(frame))?.paused).toBe(false);
  await frame.hover();
  const scrub = frame.locator("[data-video-scrub]");
  const box = await scrub.boundingBox();
  if (box === null) {
    throw new Error("scrub is not on screen");
  }
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
  await expect
    .poll(async () => (await videoState(frame))?.currentTime ?? 0)
    .toBeGreaterThan(14);
  await scrub.focus();
  await page.keyboard.press("Home");
  await expect
    .poll(async () => (await videoState(frame))?.currentTime ?? 99)
    .toBeLessThan(1);
  await expect(scrub).toHaveAttribute("aria-valuetext", SPOKEN_POSITION);
  await frame.locator("[data-video-surface]").focus();
  await page.keyboard.press("Space");
  await expect.poll(async () => (await videoState(frame))?.paused).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(async () => (await videoState(frame))?.currentTime ?? 0)
    .toBeGreaterThan(4.5);
});

test("keys reach only the focused player, and one video plays at a time", async ({
  page,
}) => {
  await openVideoScene(page);
  const first = frameIn(videoMessage(page, LANDSCAPE));
  const second = frameIn(videoMessage(page, PORTRAIT));
  await play(first);
  await play(second);
  await expect.poll(async () => (await videoState(first))?.paused).toBe(true);
  await second.locator("[data-video-surface]").focus();
  await page.keyboard.press("k");
  await expect.poll(async () => (await videoState(second))?.paused).toBe(true);
  expect((await videoState(first))?.paused).toBe(true);
  await first.locator("[data-video-surface]").focus();
  await page.keyboard.press("k");
  await expect.poll(async () => (await videoState(first))?.paused).toBe(false);
  expect((await videoState(second))?.paused).toBe(true);
});

test("speed, volume and mute are remembered on the device", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await frame.hover();
  await frame.locator("[data-video-speed]").click();
  await page.getByRole("menuitem", { name: "1.5×" }).click();
  await expect.poll(async () => (await videoState(frame))?.rate).toBe(1.5);
  await frame.hover();
  await frame.locator("[data-video-mute]").click();
  await expect.poll(async () => (await videoState(frame))?.muted).toBe(true);
  await page.reload();
  await waitForHydration(page);
  const other = frameIn(videoMessage(page, PORTRAIT));
  await play(other);
  expect(
    JSON.parse(
      (await page.evaluate(() =>
        localStorage.getItem("avazal:video-player")
      )) ?? "null"
    )
  ).toEqual({ muted: true, rate: 1.5, volume: 1 });
  expect(await videoState(other)).toMatchObject({ muted: true, rate: 1.5 });
  await other.hover();
  await expect(other.locator("[data-video-speed]")).toHaveText("1.5×");
});

test("a playing video pauses once it scrolls fully out of view", async ({
  page,
}) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, LANDSCAPE));
  await play(frame);
  await page
    .locator("[data-message]", { hasText: "All five takes" })
    .scrollIntoViewIfNeeded();
  await expect.poll(async () => (await videoState(frame))?.paused).toBe(true);
  const at = (await videoState(frame))?.currentTime ?? 0;
  expect(at).toBeGreaterThan(0.3);
});

test("failures keep the box and say what happened; retry resumes", async ({
  page,
}) => {
  let failing = true;
  await page.route("https://media.invalid/**", (route) =>
    failing
      ? route.abort("connectionfailed")
      : route.fulfill({ contentType: "video/mp4", path: LANDSCAPE_FILE })
  );
  await openVideoScene(page);
  const cases = [
    ["Standup recording", "error", "Couldn't play this video"],
    ["Old capture card export", "format", "This format can't play here"],
    ["From last year's demo day", "unavailable", "Video unavailable"],
  ] as const;
  for (const [text, kind, title] of cases) {
    const frame = frameIn(videoMessage(page, text));
    const before = await boxOf(frame);
    await frame.scrollIntoViewIfNeeded();
    await frame.locator("[data-video-poster] button").first().click();
    await expect(frame.locator(`[data-video-failure="${kind}"]`)).toContainText(
      title
    );
    expect(await boxOf(frame)).toEqual(before);
  }
  await expect(
    frameIn(videoMessage(page, "Customer call (restricted)")).locator(
      '[data-video-failure="unavailable"]'
    )
  ).toContainText("you don't have access");
  const removed = videoMessage(page, "Removed drafts");
  await expect(removed.locator('[data-video-failure="deleted"]')).toHaveCount(
    2
  );
  await expect(removed).toContainText("old-draft.mp4 was deleted in Slack.");
  expect(await boxOf(removed.locator("[data-video-frame]").nth(1))).toEqual({
    width: 480,
    height: 160,
  });
  await expect(
    frameIn(videoMessage(page, "Old capture card export")).locator(
      "[data-video-failure] a"
    )
  ).toHaveAttribute("href", DOWNLOAD);
  failing = false;
  const standup = frameIn(videoMessage(page, "Standup recording"));
  await standup.getByRole("button", { name: "Try again" }).click();
  await expect
    .poll(async () => (await videoState(standup))?.currentTime ?? 0)
    .toBeGreaterThan(0.3);
});

test("narrow players drop speed and the full time", async ({ page }) => {
  await openVideoScene(page);
  const frame = frameIn(videoMessage(page, PORTRAIT));
  await play(frame);
  await frame.hover();
  await expect(frame.locator("[data-video-speed]")).toBeHidden();
  await expect(frame.locator("[data-video-volume-popover]")).toBeHidden();
  await expect(frame.locator("[data-video-bar]")).toHaveText(
    CURRENT_TIME_ONLY,
    {
      useInnerText: true,
    }
  );
});
