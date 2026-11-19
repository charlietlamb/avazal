import { expect } from "@playwright/test";
import { test } from "../design-test";

const ALL_TABS = /^All tabs/;
const NOTIFICATIONS = /^Notifications/;
const THREADS = /^Threads/;
const CONVERSATION = /conversation=/;

for (const theme of ["light", "dark"] as const) {
  test(`Home tabs close with shared controls · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?view=activity");
    const home = page.locator('[data-tab-id="home:chat"]');
    await expect(
      home.getByRole("button", { name: "Close Notifications" })
    ).toBeVisible();
    await page.screenshot({ path: `/tmp/home-tab-open-${theme}.png` });
    await home.getByRole("button", { name: "Close Notifications" }).click();
    await expect(home).toHaveCount(0);
    await expect(page).toHaveURL(CONVERSATION);
    await page.getByRole("link", { name: NOTIFICATIONS }).click();
    await expect(home).toBeVisible();
    await home.click({ button: "middle" });
    await expect(home).toHaveCount(0);
    await page.getByRole("link", { name: THREADS }).click();
    await expect(
      home.getByRole("button", { name: "Close Threads" })
    ).toBeVisible();
    await home.click({ button: "right" });
    await page
      .getByRole("menuitem", { name: "Close tab", exact: false })
      .first()
      .click();
    await expect(home).toHaveCount(0);
    await page.getByRole("link", { name: NOTIFICATIONS }).click();
    await home.getByRole("button", { name: "Close Notifications" }).focus();
    await page.keyboard.press("Enter");
    await expect(home).toHaveCount(0);
    await page.screenshot({ path: `/tmp/home-tab-closed-${theme}.png` });
    await page.setViewportSize({ width: 350, height: 900 });
    await page.getByRole("button", { name: ALL_TABS }).click();
    await page
      .getByRole("menuitem", { name: "Reopen closed tab", exact: false })
      .click();
    await expect(
      home.getByRole("button", { name: "Close Notifications" })
    ).toBeVisible();
  });
}
