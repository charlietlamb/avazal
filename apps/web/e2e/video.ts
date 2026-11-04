import { expect, type Locator, type Page } from "@playwright/test";

const VIDEO_SCENE = "/dev/chat?conversation=chcv_c0video";

const HYDRATION_LIMIT_MS = 60_000;

export const waitForHydration = (page: Page) =>
  page.waitForFunction(
    () => {
      const poster = document.querySelector("[data-video-poster] button");
      return (
        poster !== null &&
        Object.keys(poster).some((key) => key.startsWith("__react"))
      );
    },
    null,
    { timeout: HYDRATION_LIMIT_MS }
  );

export const openVideoScene = async (page: Page) => {
  await page.goto(VIDEO_SCENE);
  await expect(page.locator("[data-video-frame]").first()).toBeVisible();
  await waitForHydration(page);
};

export const videoMessage = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

export const frameIn = (scope: Locator) =>
  scope.locator("[data-video-frame]").first();

export const play = async (frame: Locator) => {
  await frame.scrollIntoViewIfNeeded();
  await frame.locator("[data-video-poster] button").first().click();
  await expect
    .poll(() => videoState(frame).then((state) => state?.currentTime ?? 0))
    .toBeGreaterThan(0.3);
};

export interface VideoState {
  readonly currentTime: number;
  readonly muted: boolean;
  readonly paused: boolean;
  readonly rate: number;
  readonly volume: number;
}

export const videoState = (scope: Locator) =>
  scope.evaluate((element): VideoState | null => {
    const video = element.querySelector("video");
    return video === null
      ? null
      : {
          currentTime: video.currentTime,
          muted: video.muted,
          paused: video.paused,
          rate: video.playbackRate,
          volume: video.volume,
        };
  });

export const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  return box === null
    ? null
    : { width: Math.round(box.width), height: Math.round(box.height) };
};
