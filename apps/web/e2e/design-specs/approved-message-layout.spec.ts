import { expect } from "@playwright/test";
import { test } from "../design-test";

const replies = /3 replies/;
const beginning = /This is the very beginning of/;

for (const theme of ["light", "dark"] as const) {
  test(`approved message stream · ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/dev/chat?conversation=chcv_c0design&state=paper");
    const messages = page.locator("[data-message]");
    await expect(messages.first()).toBeVisible();
    await expect(page.getByRole("heading", { name: beginning })).toHaveCount(0);
    await expect(messages.first()).toHaveCSS("column-gap", "8px");
    await expect(messages.first()).toHaveCSS("height", "46px");
    await expect(page.getByRole("link", { name: replies })).toHaveCSS(
      "height",
      "22px"
    );
    await expect(messages.first().locator(".text-message").first()).toHaveCSS(
      "font-size",
      "14px"
    );
    await expect(messages.first().locator(".font-semibold").first()).toHaveCSS(
      "font-weight",
      "600"
    );
    await expect(messages.first().locator("img, span").first()).toHaveCSS(
      "width",
      "32px"
    );
    await expect(page.locator("[data-day-divider]").first()).toHaveCSS(
      "height",
      "32px"
    );
    const drop = await messages.first().evaluate((row) => {
      const header = row.querySelector("[data-message-header]");
      const avatar = row.querySelector("a[aria-label^='Open'] > *");
      return (
        (avatar?.getBoundingClientRect().top ?? 0) -
        (header?.getBoundingClientRect().top ?? 0)
      );
    });
    expect(drop).toBe(1);
    await page.screenshot({ path: info.outputPath(`stream-${theme}.png`) });
    await page.goto("/dev/chat?conversation=chcv_c0design&state=channel-empty");
    await expect(page.getByRole("heading", { name: beginning })).toBeVisible();
  });
}
