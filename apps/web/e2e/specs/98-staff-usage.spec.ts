import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.setTimeout(180_000);
test.use({ viewport: { width: 1440, height: 900 }, timezoneId: "UTC" });

const days = (slack: readonly number[], github: readonly number[]) =>
  slack.map((count, index) => ({ slack: count, github: github[index] ?? 0 }));

const person = (
  id: string,
  name: string,
  role: string,
  events: number | null,
  accounts: readonly string[]
) => ({
  id,
  name,
  email: `${name.split(" ")[0]?.toLowerCase()}@example.com`,
  image: null,
  role,
  joinedAt: "2026-11-12T09:00:00.000Z",
  accounts,
  events,
  activeDays: events === 0 ? 0 : 5,
  lastActiveAt: events === 0 ? null : "2026-12-03T10:53:00.000Z",
  days: days([40, 52, 61, 6, 4, 88, 70], [12, 15, 9, 0, 0, 30, 25]),
  inboxCreated: events === 0 ? 0 : 21,
  inboxMarkedDone: events === 0 ? 0 : 18,
  notifications: events === 0 ? 0 : 61,
});

const NORTHWIND = {
  id: "org-a",
  name: "Northwind Labs",
  logo: null,
  createdAt: "2026-11-12T09:00:00.000Z",
  members: 3,
  sources: ["github_app", "slack"],
  channels: 46,
  repositories: 12,
  messages: 1240,
  milestones: 118,
  lastActiveAt: "2026-12-03T10:53:00.000Z",
  days: days([180, 210, 230, 30, 20, 280, 220], [40, 60, 52, 6, 4, 70, 56]),
  places: [
    { kind: "slack", name: "eng-platform", events: 214 },
    { kind: "github_app", name: "northwind/api", events: 156 },
    { kind: "slack", name: "incidents", events: 131 },
  ],
  inboxCreated: 58,
  inboxMarkedDone: 41,
  notifications: 212,
  people: [
    person("member-maya", "Maya Okafor", "owner", 412, ["github", "slack"]),
    person("member-daniel", "Daniel Reyes", "member", 318, ["slack"]),
    person("member-alex", "Alex Moreau", "member", 0, []),
  ],
};

const ACME = {
  ...NORTHWIND,
  id: "org-b",
  name: "Acme",
  members: 1,
  sources: [],
  channels: 0,
  repositories: 0,
  messages: null,
  milestones: null,
  lastActiveAt: null,
  days: null,
  places: null,
  inboxCreated: null,
  inboxMarkedDone: null,
  notifications: null,
  people: [person("member-sam", "Sam Whitfield", "owner", null, [])],
};

const USAGE = {
  start: "2026-11-26T00:00:00.000Z",
  end: "2026-12-03T00:00:00.000Z",
  organizations: [NORTHWIND, ACME],
};

const STAFF_SESSION = {
  session: {
    id: "session",
    userId: "staff",
    token: "token",
    expiresAt: "2027-01-01T00:00:00.000Z",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  user: {
    id: "staff",
    name: "Charlie Lamb",
    email: "charlie@avazal.com",
    emailVerified: true,
    image: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
};

const MEMBER_SESSION = {
  ...STAFF_SESSION,
  user: { ...STAFF_SESSION.user, email: "maya@example.com" },
};

const serve = (page: Page, status: number, body: unknown, theme: string) =>
  Promise.all([
    page.addInitScript((value) => localStorage.setItem("theme", value), theme),
    page.route("**/api/auth/get-session*", (route) =>
      route.fulfill({ json: status === 200 ? STAFF_SESSION : MEMBER_SESSION })
    ),
    page.route("**/v1/staff/usage", (route) =>
      route.fulfill({ status, json: body })
    ),
  ]);

const ORGANIZATIONS_URL = /\/staff\/organizations$/;
const ORGANIZATION_URL = /\/staff\/organizations\/org-a$/;
const PERSON_URL = /\/staff\/people\/member-maya$/;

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
    await serve(page, 200, USAGE, theme);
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
    await expect(rowOf(page, "Acme")).toContainText("—");
    await expect(rowOf(page, "Acme")).toContainText("None yet");
    await expect(rowOf(page, "Northwind Labs")).toContainText("41 of 58");
    await shoot(page, `staff-organizations-${theme}`);

    await rowOf(page, "Northwind Labs").getByRole("link").click();
    await expect(page).toHaveURL(ORGANIZATION_URL);
    await expect(page.getByText("#eng-platform")).toBeVisible();
    await expect(page.getByText("46 channels")).toBeVisible();
    await expect(rowOf(page, "Alex Moreau")).toContainText("0");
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

test("non-staff see a staff-only page, no data and no staff nav", async ({
  page,
}) => {
  await serve(page, 403, { _tag: "Forbidden" }, "dark");
  await openLedger(page, "/staff");
  await expect(page.getByText("Staff only")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Organizations" })).toHaveCount(
    0
  );
  await shoot(page, "staff-usage-forbidden");
});
