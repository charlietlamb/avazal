import { expect, type Page } from "@playwright/test";

const days = (slack: readonly number[], github: readonly number[]) =>
  slack.map((count, index) => ({ slack: count, github: github[index] ?? 0 }));

export const person = (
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

export const LARGE_EVENTS = 123_456_789;

export const NORTHWIND = {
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
  notifications: 90,
  people: [
    person("member-maya", "Maya Okafor", "owner", LARGE_EVENTS, [
      "github",
      "slack",
    ]),
    person("member-daniel", "Daniel Reyes", "member", 318, ["slack"]),
    person("member-alex", "Alex Moreau", "member", 0, []),
  ],
};

export const ACME = {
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

export const USAGE = {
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

export const serveStaffUsage = (
  page: Page,
  status: number,
  body: unknown,
  theme: string
) =>
  Promise.all([
    page.addInitScript((value) => localStorage.setItem("theme", value), theme),
    page.route("**/api/auth/get-session*", (route) =>
      route.fulfill({ json: status === 200 ? STAFF_SESSION : MEMBER_SESSION })
    ),
    page.route("**/v1/staff/usage", (route) =>
      route.fulfill({ status, json: body })
    ),
  ]);

export async function assertStaffLanes(
  page: Page,
  label: string,
  names: string[],
  events: string
) {
  const table = page.getByRole("table", { name: label, exact: true });
  const header = table.getByRole("columnheader", { name: "Last active" });
  await expect(header).toBeInViewport({ ratio: 1 });
  await expect(table.getByRole("columnheader", { name: "Events" })).toHaveCSS(
    "text-align",
    "right"
  );
  await expect(table.getByText(events, { exact: true })).toHaveCSS(
    "font-variant-numeric",
    "tabular-nums"
  );
  for (const name of names) {
    const text = table.getByTitle(name, { exact: true });
    await expect(text).toHaveCSS("text-overflow", "ellipsis");
    await expect
      .poll(() =>
        text.evaluate((element) => ({
          readable: element.clientWidth >= 120,
          clipped: element.scrollWidth > element.clientWidth,
        }))
      )
      .toEqual({ readable: true, clipped: true });
    await text.hover();
    expect(await text.evaluate((element) => element.matches(":hover"))).toBe(
      true
    );
  }
}
