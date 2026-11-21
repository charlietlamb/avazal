import { expect } from "@playwright/test";
import { test } from "../design-test";

const OUT = "/tmp/hoplite-claude-code/.hoplite/artifacts/one-pane";

test.use({
  reducedMotion: "no-preference",
  contextOptions: { reducedMotion: "no-preference" },
});

for (const theme of ["dark", "light"] as const) {
  test(`one thread pane · ${theme}`, async ({ page }) => {
    await page.emulateMedia({
      colorScheme: theme,
      reducedMotion: "no-preference",
    });
    await page.goto("/dev/chat?view=activity&tab=threads");
    const list = page.getByRole("navigation", { name: "Followed threads" });
    const rows = list.getByRole("link");
    await expect(rows.first()).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${theme}-open.png` });
    console.log(
      "rows",
      await rows.count(),
      "cards",
      await page.locator("[data-pane-card]").count()
    );
    await rows.nth(1).click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${theme}-second.png` });
    console.log(
      "after click cards",
      await page.locator("[data-pane-card]").count(),
      await page.evaluate(() =>
        document.activeElement?.outerHTML.slice(0, 120)
      )
    );
    const before = await rows.count();
    await page.keyboard.press("j");
    await page.waitForTimeout(90);
    await page.screenshot({ path: `${OUT}/${theme}-leaving.png` });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${theme}-left.png` });
    console.log(
      "rows",
      before,
      "->",
      await rows.count(),
      "cards",
      await page.locator("[data-pane-card]").count()
    );
  });
}
