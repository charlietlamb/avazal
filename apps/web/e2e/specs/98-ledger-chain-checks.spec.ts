import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

const CHAIN = "/chains/ENG-418";
const EARLIER = /^Show \d+ earlier events$/;

const timeline = (page: Page) => page.locator("main ol").first();

const checksRow = (page: Page, sha: string) =>
  timeline(page).locator("li", { hasText: sha }).locator("button").first();

const checkList = (page: Page, sha: string) =>
  timeline(page)
    .locator("li", { hasText: sha })
    .getByRole("list", { name: "Checks" });

const openEarlier = async (page: Page) => {
  await page.getByRole("button", { name: EARLIER }).click();
  await expect(checksRow(page, "9c1e7b2")).toBeVisible();
};

test("a commit's checks are never split by the earlier-events gap", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  await expect(timeline(page).getByText("9c1e7b2")).toHaveCount(0);
  await expect(checksRow(page, "7d41c0e")).toBeVisible();
  await openEarlier(page);
  await expect(timeline(page).getByText("9c1e7b2")).toHaveCount(1);
});

test("every check on a commit is one row, a failure names itself and opens its list", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  await openEarlier(page);

  const failing = checksRow(page, "9c1e7b2");
  await expect(failing).toContainText("CI / test failed on");
  await expect(failing).toHaveAttribute("aria-expanded", "true");
  await expect(failing.getByTitle("1 failed")).toBeVisible();
  await expect(failing.getByTitle("4 passed")).toBeVisible();

  const failed = checkList(page, "9c1e7b2").getByRole("listitem");
  await expect(failed).toHaveCount(5);
  await expect(failed.first()).toContainText("CI / test");
  await expect(failed.first()).toContainText("GitHub Actions");
  await expect(failed.first().getByTitle("2 events")).toBeVisible();
  await expect(failed.first()).toContainText("3m 04s");
  await expect(
    failed.first().getByRole("img", { name: "Blocked" })
  ).toBeVisible();

  const passing = checksRow(page, "7d41c0e");
  await expect(passing).toContainText("checks passed on");
  await expect(passing).toHaveAttribute("aria-expanded", "false");
  await expect(passing.getByTitle("4 passed")).toBeVisible();
  await expect(checkList(page, "7d41c0e")).toHaveCount(0);

  await passing.click();
  const passed = checkList(page, "7d41c0e").getByRole("listitem");
  await expect(passed).toHaveCount(4);
  await expect(
    passed.filter({ hasText: "CI / test" }).getByTitle("2 events")
  ).toBeVisible();
  await passing.click();
  await expect(checkList(page, "7d41c0e")).toHaveCount(0);

  await expect(timeline(page)).not.toContainText("Charlie ran checks");
});

test("legacy suites without runs fold into one row with a count", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  const legacy = checksRow(page, "02f29da");
  await expect(legacy).toContainText("Checks passed on");
  await legacy.click();
  const rows = checkList(page, "02f29da").getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows.first().getByTitle("13 events")).toBeVisible();
});

test("the linked panel names each commit with its worst outcome", async ({
  page,
}) => {
  await openLedger(page, CHAIN);
  const linked = page.getByRole("complementary");
  await expect(linked.getByText("7d41c0e", { exact: true })).toBeVisible();
  await expect(linked.getByText("4 passed", { exact: true })).toBeVisible();
  await expect(linked.getByText("Checks on", { exact: false })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`chain checks, ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    await openLedger(page, CHAIN);
    await openEarlier(page);
    await checksRow(page, "7d41c0e").click();
    await expect(checkList(page, "7d41c0e")).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`chain-checks-${colorScheme}.png`),
      animations: "disabled",
      fullPage: true,
    });
  });
}
