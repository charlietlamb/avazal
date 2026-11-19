import { expect } from "@playwright/test";
import { test } from "../design-test";

for (const theme of ["light", "dark"] as const) {
  test(`rail shots · ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?view=activity");
    const rail = page.getByRole("navigation", { name: "Apps" });
    await expect(
      rail.getByRole("link", { name: /^Notifications/ })
    ).toHaveAttribute("aria-current", "page");
    await page.waitForTimeout(800);
    await page.screenshot({ path: `/tmp/rail-notifications-${theme}.png` });
    await page.getByRole("link", { name: /^design/ }).first().click();
    await expect(rail.getByRole("link", { name: /^Home/ })).toHaveAttribute(
      "aria-current",
      "page"
    );
    await rail.getByRole("link", { name: /^Notifications/ }).hover();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `/tmp/rail-home-${theme}.png` });
  });
}
