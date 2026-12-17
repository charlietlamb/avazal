import { expect, type Locator, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";

const MESSAGE = "✅ staging is green, cutting the release after lunch 🚀";

const lineHeights = (locator: Locator) =>
  locator.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    line: Number.parseFloat(getComputedStyle(element).lineHeight),
  }));

test.skip(
  Boolean(process.env.VITE_LEDGER_API_URL),
  "reads the in-browser Ledger mock"
);

test("Slack shortcodes read as emoji in the Log row and event pane, on the text's line height", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLedger(page, "/log");
  const row = page.getByText(MESSAGE, { exact: true });
  await expect(row).toBeVisible();
  await expect(page.getByText(":white_check_mark:")).toHaveCount(0);

  await row.click();
  const body = page.locator("p").filter({ hasText: MESSAGE });
  await expect(body).toBeVisible();
  const { height, line } = await lineHeights(body);
  expect(height % line).toBe(0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({ path: info.outputPath(`log-${colorScheme}.png`) });
  }
});
