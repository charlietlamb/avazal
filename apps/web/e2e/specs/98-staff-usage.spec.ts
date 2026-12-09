import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import {
  ACME,
  assertStaffLanes,
  NORTHWIND,
  person,
  serveStaffUsage,
  USAGE,
} from "../ledger/support/staff-usage";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

const ORGANIZATIONS_URL = /\/staff\/organizations$/;
const ORGANIZATION_URL = /\/staff\/organizations\/org-a$/;
const PERSON_URL = /\/staff\/people\/member-maya$/;
const ACME_CELL = /Acme$/;
const ALEX_CELL = /Alex Moreau$/;

const rowOf = (page: Page, name: string) =>
  page.getByRole("row").filter({ hasText: name });

const shoot = (page: Page, name: string) =>
  page.screenshot({
    path: test.info().outputPath(`${name}.png`),
    animations: "disabled",
  });

for (const theme of ["dark", "light"]) {
  test(`staff browse usage by organization and person (${theme})`, async ({
    page,
  }) => {
    await serveStaffUsage(page, 200, USAGE, theme);
    await openLedger(page, "/staff");
    const nav = page.getByRole("navigation").or(page.locator("aside")).first();
    await expect(
      nav.getByRole("link", { name: "Northwind Labs" })
    ).toBeVisible();
    await expect(
      page.getByText("Last 7 days · 26 Nov – 2 Dec UTC")
    ).toBeVisible();
    await expect(page.getByText("Events per day")).toBeVisible();
    await expect(rowOf(page, "Northwind Labs")).toContainText("1,358");
    await expect(rowOf(page, "Northwind Labs")).toContainText("2 of 3");
    await expect(rowOf(page, "Slack")).toContainText("46 channels");
    await expect(rowOf(page, "GitHub")).toContainText("1 of 2");
    await shoot(page, `staff-overview-${theme}`);

    await page.getByRole("link", { name: "View all" }).click();
    await expect(page).toHaveURL(ORGANIZATIONS_URL);
    await expect(rowOf(page, "Acme").getByRole("cell")).toHaveText([
      ACME_CELL,
      "—",
      "0 of 1",
      "0",
      "0",
      "—",
      "—",
      "—",
      "—",
    ]);
    await expect(rowOf(page, "Northwind Labs")).toContainText("41 of 58");
    await shoot(page, `staff-organizations-${theme}`);

    const eventCell = await rowOf(page, "Northwind Labs")
      .getByRole("cell", { name: "1,358", exact: true })
      .boundingBox();
    if (eventCell === null) {
      throw new Error("Organization event cell is not visible");
    }
    await page.mouse.click(
      eventCell.x + eventCell.width / 2,
      eventCell.y + eventCell.height / 2
    );
    await expect(page).toHaveURL(ORGANIZATION_URL);
    await expect(page.getByText("#eng-platform")).toBeVisible();
    await expect(page.getByText("46 channels")).toBeVisible();
    await expect(rowOf(page, "Alex Moreau").getByRole("cell")).toHaveText([
      ALEX_CELL,
      "0",
      "—",
      "0",
      "—",
    ]);
    await shoot(page, `staff-organization-${theme}`);

    await rowOf(page, "Maya Okafor").getByRole("link").click();
    await expect(page).toHaveURL(PERSON_URL);
    await expect(page.getByText("maya@example.com")).toBeVisible();
    await expect(page.getByText("Owner")).toBeVisible();
    await shoot(page, `staff-person-${theme}`);

    await page.goto("/staff/people?q=sam");
    await expect(rowOf(page, "Sam Whitfield")).toContainText("Acme");
    await expect(rowOf(page, "Maya Okafor")).toHaveCount(0);
    await page.goto("/staff/people");
    await expect(rowOf(page, "Maya Okafor")).toBeVisible();
    await shoot(page, `staff-people-${theme}`);
  });
}

test("staff table names keep space and expose clipped text", async ({
  page,
}) => {
  const longOrganization = "Northwind Research and Development "
    .repeat(5)
    .trim();
  const longPerson = "Alexandria Patel-Rodriguez ".repeat(5).trim();
  await serveStaffUsage(
    page,
    200,
    {
      ...USAGE,
      organizations: [
        {
          ...NORTHWIND,
          name: longOrganization,
          people: [
            person("member-long", longPerson, "owner", 300, [
              "github",
              "slack",
              "linear",
              "email",
            ]),
          ],
        },
        ACME,
        { ...ACME, id: "org-b-duplicate", people: [] },
      ],
    },
    "dark"
  );
  await openLedger(page, "/staff");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(
    page
      .getByRole("table", { name: "Sources" })
      .getByRole("columnheader", { name: "Watching" })
  ).toBeInViewport({ ratio: 1 });
  await page.getByRole("link", { name: "View all" }).click();
  const nav = page.getByRole("navigation", { name: "Dashboard" });
  const staffLink = (href: string) => nav.locator(`a[href="${href}"]`);

  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await assertStaffLanes(page, "Organizations", [longOrganization], "1,358");
    const duplicates = rowOf(page, "Acme").getByRole("link");
    await expect(
      duplicates.first().getByText("org-b", { exact: true })
    ).toBeVisible();
    await expect(
      duplicates.last().getByText("uplicate", { exact: true })
    ).toBeVisible();

    await staffLink("/staff/people").click();
    await assertStaffLanes(
      page,
      "People",
      [longPerson, longOrganization],
      "300"
    );
    await staffLink("/staff/organizations").click();
  }
});

test("non-staff see a staff-only page, no data and no staff nav", async ({
  page,
}) => {
  await serveStaffUsage(page, 403, { _tag: "Forbidden" }, "dark");
  await openLedger(page, "/staff");
  await expect(page.getByText("Staff only")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Organizations" })).toHaveCount(
    0
  );
  await shoot(page, "staff-usage-forbidden");
});
