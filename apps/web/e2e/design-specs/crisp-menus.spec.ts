import { expect } from "@playwright/test";
import { test } from "../design-test";

const MEMBERS = /Sarah, Priya and Daniel/;
for (const theme of ["light", "dark"] as const) {
  test(`compact menus keep keyboard and dismissal behavior · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?state=types&conversation=chcv_c0types");
    const trigger = page.getByRole("button", { name: MEMBERS });
    await expect(trigger).toBeVisible();
    await expect
      .poll(
        () =>
          trigger.evaluate((e) =>
            Object.keys(e).some((key) => key.startsWith("__reactProps"))
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    await trigger.scrollIntoViewIfNeeded();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const popover = page.getByRole("dialog", { name: "Membership activity" });
    await expect(popover).toBeVisible();
    await expect(popover.getByRole("link")).toHaveCount(4);
    expect(await popover.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
      true
    );
    await page.screenshot({ path: info.outputPath(`membership-${theme}.png`) });
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(trigger).toBeFocused();
    const message = page
      .locator("[data-message]")
      .filter({ hasText: "The retry was swallowing the error:" })
      .first();
    await message.hover();
    const more = message.getByRole("button", { name: "More actions" });
    await more.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(menu.locator("[data-highlighted]")).toHaveCount(1);
    await page.screenshot({ path: info.outputPath(`dropdown-${theme}.png`) });
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();
  });
}
