import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1440, height: 1000 }, timezoneId: "UTC" });

const CHAIN = "/chains/AUT-40";
const LINKED = [/^AUT-40/, /^# team/, /^autumn#6864/];
const PULL = /autumn#6864/;
const STAGING = /Staging/;
const STAGING_APPS = /Staging2 apps/;

const sidebar = (page: Page) => page.getByRole("complementary");

test("the sidebar in light and dark", async ({ page }) => {
  await openLedger(page, CHAIN);
  await expect(sidebar(page).getByText("Linked")).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await sidebar(page).screenshot({
      path: test.info().outputPath(`chain-linked-${colorScheme}.png`),
    });
  }
});

test("Linked lists what you'd open and deploys fold into one property", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  const linked = sidebar(page).locator("section", { hasText: "Linked" });
  await expect(linked.locator("h3")).toHaveText("Linked3");
  await expect(linked.getByRole("link")).toHaveText(LINKED);
  await expect(linked.getByRole("link", { name: PULL })).toHaveAttribute(
    "href",
    "https://github.com/autumn/autumn/pull/6864"
  );
  await expect(linked).not.toContainText("183c92b");
  await expect(linked).not.toContainText("Deployment to");

  const deployed = sidebar(page).getByRole("link", { name: STAGING });
  await expect(deployed).toHaveText(STAGING_APPS);
  await expect(deployed).toHaveAttribute(
    "href",
    "https://staging-vite.vercel.app"
  );
});
