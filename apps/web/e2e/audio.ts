import { expect, type Locator, type Page } from "@playwright/test";
import { expectHydrated } from "./hydration";
import { reveal } from "./stream";

const AUDIO_SCENE = "/dev/chat?conversation=chcv_c0audio";

const HYDRATION_LIMIT_MS = 60_000;

export const openAudioScene = async (page: Page) => {
  await page.goto(AUDIO_SCENE);
  const first = page.locator("[data-audio-player]").first();
  await expect(first).toBeVisible({ timeout: HYDRATION_LIMIT_MS });
  await expectHydrated(first.locator("[data-audio-play]"), HYDRATION_LIMIT_MS);
};

export const audioMessage = (page: Page, text: string) =>
  page.locator("[data-message]", { hasText: text }).first();

export const playerIn = async (scope: Locator) => {
  const player = scope.locator("[data-audio-player]").first();
  await reveal(player);
  return player;
};

export interface AudioState {
  readonly currentTime: number;
  readonly paused: boolean;
  readonly rate: number;
}

export const audioState = (player: Locator) =>
  player.evaluate((element): AudioState | null => {
    const audio = element.querySelector("audio");
    return audio === null
      ? null
      : {
          currentTime: audio.currentTime,
          paused: audio.paused,
          rate: audio.playbackRate,
        };
  });

export const playAudio = async (player: Locator) => {
  await player.locator("[data-audio-play]").click();
  await expect
    .poll(() => audioState(player).then((state) => state?.currentTime ?? 0))
    .toBeGreaterThan(0.3);
};
