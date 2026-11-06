import { expect, test } from "@playwright/test";
import {
  audioMessage,
  audioState,
  openAudioScene,
  playAudio,
  playerIn,
} from "../audio";

const RECORDING = "ScreenRecording_11-06-2026 1-51-38 pm_1.mp3";
const RECORDING_META = /^0:09 · \d+(\.\d+)? KB$/;
const DOWNLOAD = /download=1/;
const ELAPSED = /^0:0[1-9]$/;

test.beforeEach(({ page }) => openAudioScene(page));

test("an mp3 renders as an inline player, not a file chip", async ({
  page,
}) => {
  const message = page
    .locator("[data-message]")
    .filter({ has: page.getByText(RECORDING, { exact: true }) })
    .first();
  const player = await playerIn(message);
  await expect(player.locator("[data-audio-title]")).toHaveText(RECORDING);
  await expect(player.locator("[data-audio-meta]")).toHaveText(RECORDING_META);
  await expect(player.locator("[data-audio-time]")).toHaveText("0:00");
  await expect(player.locator("[data-audio-speed]")).toHaveText("1×");
  await expect(message.getByText(RECORDING, { exact: true })).toHaveCount(1);
  await expect(player.locator("[data-audio-download]")).toHaveAttribute(
    "href",
    DOWNLOAD
  );
  expect((await player.boundingBox())?.width).toBe(400);
});

test("play, pause and the clock follow the audio element", async ({ page }) => {
  const player = await playerIn(audioMessage(page, "Two takes"));
  await playAudio(player);
  await expect(player).toHaveAttribute("data-playing", "");
  await expect(player.locator("[data-audio-time]")).toHaveText(ELAPSED, {
    timeout: 5000,
  });
  await player.getByRole("button", { name: "Pause take-1.mp3" }).click();
  await expect(player).toHaveAttribute("data-paused", "");
  expect((await audioState(player))?.paused).toBe(true);
});

test("seeking by keyboard and pointer moves the playhead", async ({ page }) => {
  const player = await playerIn(audioMessage(page, "Two takes"));
  const scrub = player.getByRole("slider", { name: "Seek" });
  await playAudio(player);
  await player.locator("[data-audio-play]").click();
  await scrub.focus();
  await page.keyboard.press("Home");
  await expect
    .poll(() => audioState(player).then((state) => state?.currentTime))
    .toBeLessThan(0.5);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => audioState(player).then((state) => state?.currentTime))
    .toBeGreaterThan(4);
  const box = await scrub.boundingBox();
  if (box === null) {
    throw new Error("scrub has no box");
  }
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await expect
    .poll(() => audioState(player).then((state) => state?.currentTime))
    .toBeGreaterThan(6.5);
});

test("the speed menu sets the playback rate", async ({ page }) => {
  const player = await playerIn(audioMessage(page, "Two takes"));
  await player.locator("[data-audio-speed]").click();
  await page.getByRole("menuitem", { name: "1.5×" }).click();
  await expect(player.locator("[data-audio-speed]")).toHaveText("1.5×");
  await playAudio(player);
  expect((await audioState(player))?.rate).toBe(1.5);
});

test("starting one player pauses the other", async ({ page }) => {
  const message = audioMessage(page, "Two takes");
  await playerIn(message);
  const players = message.locator("[data-audio-player]");
  await expect(players).toHaveCount(2);
  await playAudio(players.nth(0));
  await playAudio(players.nth(1));
  expect((await audioState(players.nth(0)))?.paused).toBe(true);
  expect((await audioState(players.nth(1)))?.paused).toBe(false);
});

test("files without a known duration or size still read cleanly", async ({
  page,
}) => {
  const player = await playerIn(audioMessage(page, "No duration on this one"));
  await expect(player.locator("[data-audio-title]")).toHaveText(
    "standup-notes.m4a"
  );
  await expect(player.locator("[data-audio-meta]")).toHaveText("");
  await playAudio(player);
  await expect(player.locator("[data-audio-meta]")).toHaveText("0:09");
});

test("a file that won't load says so and disables play", async ({ page }) => {
  const player = await playerIn(audioMessage(page, "Slack is slow today"));
  await player.locator("[data-audio-play]").click();
  await expect(player.locator("[data-audio-meta]")).toHaveText(
    "Couldn't play this file"
  );
  await expect(player).toHaveAttribute("data-failed", "");
  await expect(player.locator("[data-audio-play]")).toBeDisabled();
});
