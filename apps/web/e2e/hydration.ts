import { expect, type Locator } from "@playwright/test";

const HYDRATION_TIMEOUT_MS = 30_000;

export const expectHydrated = (
  locator: Locator,
  timeout = HYDRATION_TIMEOUT_MS
) =>
  expect
    .poll(
      () =>
        locator.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps"))
        ),
      { timeout }
    )
    .toBe(true);
