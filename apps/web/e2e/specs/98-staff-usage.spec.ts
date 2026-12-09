import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

const organization = (
  id: string,
  name: string,
  messages: number | null,
  members: number
) => ({
  id,
  name,
  members,
  providers: 2,
  active: 2,
  channels: 4,
  repositories: 3,
  messages,
  milestones: 12,
  inboxCreated: 5,
  inboxMarkedDone: 2,
  notifications: 1,
});

const USAGE = {
  start: "2026-11-26T00:00:00.000Z",
  end: "2026-12-03T00:00:00.000Z",
  organizations: [
    organization("org-a", "Northwind", 1240, 14),
    organization("org-b", "Acme", null, 3),
  ],
};

const serve = (page: Page, status: number, body: unknown, theme: string) =>
  Promise.all([
    page.addInitScript((value) => localStorage.setItem("theme", value), theme),
    page.route("**/v1/staff/usage", (route) =>
      route.fulfill({ status, json: body })
    ),
  ]);

const rowOf = (page: Page, name: string) =>
  page.getByRole("row").filter({ hasText: name });

for (const theme of ["light", "dark"]) {
  test(`staff see every organization by name with one total row (${theme})`, async ({
    page,
  }) => {
    await serve(page, 200, USAGE, theme);
    await openLedger(page, "/staff");
    await expect(
      page.getByText("Last 7 days · 26 Nov – 2 Dec UTC")
    ).toBeVisible();
    await expect(rowOf(page, "Northwind")).toContainText("1,240");
    await expect(rowOf(page, "Acme")).toContainText("—");
    const total = rowOf(page, "All organizations");
    await expect(total).toContainText("17");
    await expect(total).toContainText("—");
    await expect(total).toContainText("24");
    await page.screenshot({
      path: test.info().outputPath(`staff-usage-${theme}.png`),
      animations: "disabled",
    });
  });
}

test("non-staff see a staff-only page and no data", async ({ page }) => {
  await serve(page, 403, { _tag: "Forbidden" }, "dark");
  await openLedger(page, "/staff");
  await expect(page.getByText("Staff only")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath("staff-usage-forbidden.png"),
    animations: "disabled",
  });
});
