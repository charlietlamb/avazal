import { expect, test } from "@playwright/test";
import {
  BACKGROUNDS,
  backgroundFixture,
  greetingContrast,
  openNewTab,
  uploadBackground,
} from "../new-tab";

const LARGE_TEXT = 3;
const BODY_TEXT = 4.5;

for (const theme of ["light", "dark"] as const) {
  test(`the new tab greeting stays legible on every background in ${theme}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openNewTab(page, theme);
    for (const name of BACKGROUNDS) {
      await uploadBackground(page, backgroundFixture(name));
      const { mean, worst } = await greetingContrast(page);
      expect(worst, `${name} worst block`).toBeGreaterThanOrEqual(LARGE_TEXT);
      expect(mean, `${name} mean`).toBeGreaterThanOrEqual(BODY_TEXT);
    }
  });
}
