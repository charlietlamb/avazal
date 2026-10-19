import { expect, test } from "@playwright/test";
import { CORPUS, VISUAL } from "../corpus";
import { openThread, visibleText } from "../support";

test.skip(
  process.platform !== "darwin" && !process.env.E2E_VISUAL,
  "visual baselines are recorded on macOS; set E2E_VISUAL=1 to record others"
);

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });

    for (const email of CORPUS.filter(({ slug }) => VISUAL.includes(slug))) {
      test(email.slug, async ({ page }) => {
        await page.addInitScript((value) => {
          localStorage.setItem("theme", value);
        }, theme);
        await openThread(page, email.tab, email.subject);
        await visibleText(page);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator("article")).toHaveScreenshot(
          `${email.slug}-${theme}.png`,
          { mask: [page.locator("time")] }
        );
      });
    }
  });
}
