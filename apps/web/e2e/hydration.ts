import { expect, type Locator } from "@playwright/test";

const HYDRATION_TIMEOUT_MS = 30_000;

/* React attaches its props to hydrated DOM nodes under a __reactProps key;
   until then clicks and typing land on inert server HTML. */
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
