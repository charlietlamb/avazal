import { expect, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();

const CHARLIE = /Charlie Lamb/;
const OPEN_CHAINS = /Open chains/;
const CHAIN_URL = /\/chains\//;
const CHARLIE_URL = /\/people\/per_charlie/;

test.use({ viewport: { width: 1440, height: 900 } });

for (const colorScheme of ["light", "dark"] as const) {
  test(`each person's row shows their latest activity and chain (${colorScheme})`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await openLedger(page, "/people");
    const main = page.locator("main");
    for (const column of ["Name", "Sources", "Latest", "Chain", "Active"]) {
      await expect(main.getByText(column, { exact: true })).toBeVisible();
    }
    const charlie = main.getByRole("link", { name: CHARLIE });
    await expect(charlie).toContainText("Merged");
    await expect(charlie).toContainText("#1196");
    await page.screenshot({
      path: info.outputPath(`people-${colorScheme}.png`),
    });
  });

  test(`a person's page lists the open chains from their activity (${colorScheme})`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await openLedger(page, "/people/per_charlie");
    const chains = page.locator("section", {
      has: page.getByRole("heading", { name: OPEN_CHAINS }),
    });
    const first = chains.getByRole("link").first();
    await expect(first).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`person-${colorScheme}.png`),
    });
    await first.click();
    await expect(page).toHaveURL(CHAIN_URL);
  });
}

test("people stay usable at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openLedger(page, "/people");
  const main = page.locator("main");
  await expect(main.getByText("Latest", { exact: true })).toBeHidden();
  await main.getByRole("link", { name: CHARLIE }).click();
  await expect(page).toHaveURL(CHARLIE_URL);
});
