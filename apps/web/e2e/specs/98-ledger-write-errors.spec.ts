import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const KEY_ACTIONS = /actions$/;
const LOG_OPEN = /\/log\?.*open=/;
const ONE_LINE = 56;

mockOnly();
test.use({ viewport: { width: 1100, height: 800 }, timezoneId: "UTC" });

const failing = (page: Page, operations: readonly string[]) =>
  page.evaluate((fail) => {
    window.__LEDGER_FIXTURE__ = { ...window.__LEDGER_FIXTURE__, fail };
  }, operations);

const bottomOf = async (page: Page, selector: string) => {
  const box = await page.locator(selector).first().boundingBox();
  return box === null ? Number.POSITIVE_INFINITY : box.y + box.height;
};

for (const scheme of ["light", "dark"] as const) {
  test(`a failed revoke shows one toast, clear of a wrapped footer · ${scheme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript((theme) => {
      localStorage.setItem("theme", theme);
    }, scheme);
    await openLedger(page, "/settings/api-keys");
    await failing(page, ["keys.revoke"]);
    await page.getByRole("button", { name: KEY_ACTIONS }).first().click();
    await page.getByRole("menuitem", { name: "Revoke key" }).click();
    const toasts = page.locator("[data-sonner-toast]");
    await expect(toasts.getByText("Couldn’t revoke that key")).toBeVisible();

    await page
      .getByRole("navigation", { name: "Settings" })
      .getByRole("link", { name: "Settings", exact: true })
      .click();
    await page.getByText("#1184").first().click();
    await expect(page).toHaveURL(LOG_OPEN);
    await page.getByRole("separator", { name: "Resize side pane" }).focus();
    await page.keyboard.press("End");
    const footer = page
      .getByRole("complementary", { name: "Event" })
      .locator("footer");
    await expect
      .poll(async () => (await footer.boundingBox())?.height ?? 0)
      .toBeGreaterThan(ONE_LINE);

    await expect(toasts).toHaveCount(1);
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    const footerTop = (await footer.boundingBox())?.y ?? 0;
    await expect
      .poll(() => bottomOf(page, "[data-sonner-toast]"))
      .toBeLessThanOrEqual(footerTop);
    await page.screenshot({
      path: info.outputPath(`write-error-${scheme}.png`),
    });
  });
}
