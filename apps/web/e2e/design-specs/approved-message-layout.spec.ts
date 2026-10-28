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
    await expect(messages.first()).toHaveCSS("column-gap", "10px");
    await expect(messages.first()).toHaveCSS("height", "50px");
    await expect(page.getByRole("link", { name: replies })).toHaveCSS(
      "height",
      "24px"
    );
    await expect(messages.first().locator(".text-message").first()).toHaveCSS(
      "font-size",
      "15px"
    );
    await expect(messages.first().locator(".font-bold").first()).toHaveCSS(
      "font-weight",
      "700"
    );
    await page.screenshot({ path: info.outputPath(`stream-${theme}.png`) });
    await page.goto("/dev/chat?conversation=chcv_c0design&state=channel-empty");
    await expect(page.getByRole("heading", { name: beginning })).toBeVisible();
  });
}
