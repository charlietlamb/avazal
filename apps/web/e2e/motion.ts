import type { PlaywrightTestOptions } from "@playwright/test";

const motion = (
  reducedMotion: "reduce" | "no-preference"
): Pick<PlaywrightTestOptions, "contextOptions" | "reducedMotion"> => ({
  reducedMotion,
  contextOptions: { reducedMotion },
});

export const FULL_MOTION = motion("no-preference");

export const REDUCED_MOTION = motion("reduce");
