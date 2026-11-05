import { expect, type Locator, type Page } from "@playwright/test";
import { expectHydrated } from "./hydration";

const VIDEO_SCENE = "/dev/chat?conversation=chcv_c0video";

const HYDRATION_LIMIT_MS = 60_000;

export const waitForHydration = (page: Page) =>
  expectHydrated(
    page.locator("[data-video-poster] button").first(),
    HYDRATION_LIMIT_MS
  );

export const openVideoScene = async (page: Page) => {
  await page.goto(VIDEO_SCENE);
  await expect(page.locator("[data-video-frame]").first()).toBeVisible({
    timeout: HYDRATION_LIMIT_MS,
  });
  await waitForHydration(page);
};

export const videoMessage = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

export const frameIn = (scope: Locator) =>
  scope.locator("[data-video-frame]").first();

const scrollUp = (page: Page) =>
  page
    .locator("[data-message]")
    .first()
    .evaluate((row) => {
      let scroller = row.parentElement;
      while (
        scroller !== null &&
        getComputedStyle(scroller).overflowY !== "auto"
      ) {
        scroller = scroller.parentElement;
      }
      scroller?.scrollBy(0, -scroller.clientHeight);
    });

export const reveal = async (target: Locator) => {
  await expect
    .poll(async () => {
      if ((await target.count()) > 0) {
        return true;
      }
      await scrollUp(target.page());
      return false;
    })
    .toBe(true);
  await target.scrollIntoViewIfNeeded();
};

export const scrollPast = (target: Locator) =>
  target.evaluate((element) => {
    let scroller = element.parentElement;
    while (
      scroller !== null &&
      getComputedStyle(scroller).overflowY !== "auto"
    ) {
      scroller = scroller.parentElement;
    }
    const top = scroller?.getBoundingClientRect().top ?? 0;
    scroller?.scrollBy(0, element.getBoundingClientRect().bottom - top + 8);
  });

export const play = async (frame: Locator) => {
  await reveal(frame);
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
