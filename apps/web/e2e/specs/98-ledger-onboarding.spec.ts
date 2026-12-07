import { DEFAULT_GITHUB_SCOPE } from "@avazal/ledger/schema/github-scope";
import { expect, type Page, test } from "@playwright/test";
import { skipOnboarding } from "../support";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with E2E_LEDGER_LIVE=1"
);
test.setTimeout(120_000);

const API = "**/api/ledger/v1";
const SLACK_AUTHORIZE = "https://slack.com/oauth/v2/authorize?state=e2e";
const GITHUB_INSTALL =
  "https://github.com/apps/avazal/installations/new?state=e2e";
const LINEAR_CONNECT = "**/api/ledger/linear/connect";
const LOADED = 60_000;
const SOURCES = /\/sources$/;
const INBOX = /\/inbox$/;
const RELEASES = /releases/;

const CHANNELS = [
  { id: "C_ENG", name: "eng", memberCount: 14 },
  { id: "C_RELEASES", name: "releases", memberCount: 9 },
  { id: "C_DEPLOYS", name: "deploys", memberCount: 6 },
  { id: "C_INCIDENTS", name: "incidents", memberCount: 11 },
  { id: "C_GENERAL", name: "general", memberCount: 31 },
  { id: "C_RANDOM", name: "random", memberCount: 29 },
  { id: "C_DESIGN", name: "design", memberCount: 3 },
];

const TEAMS = [
  { id: "t_ava", key: "AVA", name: "Avazal", issueCount: 12, selected: true },
  { id: "t_des", key: "DES", name: "Design", issueCount: 4, selected: true },
  { id: "t_led", key: "LED", name: "Ledger", issueCount: 9, selected: true },
];

const SLACK_SOURCE = {
  id: "src_slack",
  name: "Acme Slack",
  kind: "slack",
  status: "waiting",
  enabled: true,
  owner: { name: "Fixture Admin", id: "per_fixture" },
  visibility: "workspace",
  createdAt: "2026-12-06T10:00:00.000Z",
  webhook: { url: "https://example.invalid/slack", fields: [], secretHint: "" },
};

const LINEAR_CONNECTION = {
  organizationId: "lin_acme",
  name: "Acme",
  urlKey: "acme",
  status: "waiting",
};

interface Saved {
  readonly body: unknown;
  readonly path: string;
}

const back = (page: Page, search: string) =>
  `${new URL(page.url()).origin}/sources?${search}`;

async function useOnboardingFixture(
  page: Page,
  { member = false, github = "approval", linearConfigured = true } = {}
) {
  let sources: unknown[] = [];
  let linear: unknown[] = [];
  const saved: Saved[] = [];
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: sources } })
  );
  await page.route(`${API}/sources.catalog`, async (route) => {
    const response = await route.fetch();
    const { items } = await response.json();
    const slack = {
      id: "cat_slack",
      kind: "slack",
      name: "Slack",
      description: "",
    };
    await route.fulfill({ json: { items: [...items, slack] } });
  });
  await page.route(`${API}/github/status`, (route) =>
    route.fulfill({ json: { configured: true, connections: [] } })
  );
  await page.route(`${API}/linear/status`, (route) =>
    route.fulfill({
      json: { configured: linearConfigured, connections: linear },
    })
  );
  await page.route(`${API}/slack/start`, (route) =>
    route.fulfill({ json: { url: SLACK_AUTHORIZE } })
  );
  await page.route(`${API}/github/start`, (route) =>
    route.fulfill({ json: { url: GITHUB_INSTALL } })
  );
  await page.route(SLACK_AUTHORIZE, (route) => {
    sources = [SLACK_SOURCE];
    return route.fulfill({
      status: 303,
      headers: { location: back(page, "slack=connected&source=src_slack") },
    });
  });
  await page.route(GITHUB_INSTALL, (route) =>
    route.fulfill({
      status: 303,
      headers: { location: back(page, `github=${github}`) },
    })
  );
  await page.route(LINEAR_CONNECT, (route) => {
    linear = [LINEAR_CONNECTION];
    return route.fulfill({
      status: 303,
      headers: {
        location: back(page, "linear=connected&organization=lin_acme"),
      },
    });
  });
  await page.route(`${API}/sources.slack.channels.list`, (route) =>
    route.fulfill({ json: { items: CHANNELS } })
  );
  await page.route(`${API}/sources.linear.teams.list`, (route) =>
    route.fulfill({ json: { items: TEAMS } })
  );
  await page.route(`${API}/sources.github.repos.list`, (route) =>
    route.fulfill({ json: { items: [], scope: DEFAULT_GITHUB_SCOPE } })
  );
  for (const path of [
    "sources.slack.channels.save",
    "sources.linear.teams.save",
    "sources.github.repos.save",
  ]) {
    await page.route(`${API}/${path}`, (route) => {
      saved.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({ json: {} });
    });
  }
  if (member) {
    await page.route(`${API}/settings.get`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), role: "member" },
      });
    });
  }
  return saved;
}

const dialog = (page: Page) => page.getByRole("dialog");

const shot = async (page: Page, name: string) => {
  const path = test.info().outputPath(`${name}.png`);
  await page.screenshot({ path, animations: "disabled" });
  await test.info().attach(name, { path, contentType: "image/png" });
};

test.use({ colorScheme: "dark", viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    if (sessionStorage.getItem("e2e.fresh") === null) {
      sessionStorage.setItem("e2e.fresh", "1");
      localStorage.removeItem("avazal.onboarding.dismissed");
    }
  });
});

test("a manager picks Slack, GitHub and Linear, relays through each sign-in and chooses what to record", async ({
  page,
}) => {
  const saved = await useOnboardingFixture(page);
  await page.goto("/");

  const pick = dialog(page);
  await expect(
    pick.getByRole("heading", { name: "Pick your sources" })
  ).toBeVisible({ timeout: LOADED });
  for (const name of ["Slack", "GitHub", "Linear"]) {
    await expect(pick.getByRole("button", { name })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  }
  await expect(pick.getByRole("img", { name: "Jira soon" })).toBeVisible();
  await shot(page, "o1-pick");
  await pick.getByRole("button", { name: "Linear" }).click();
  await expect(pick.getByText("2 picked")).toBeVisible();
  await pick.getByRole("button", { name: "Linear" }).click();
  await pick.getByRole("button", { name: "Connect 3" }).click();

  const relay = dialog(page);
  await expect(relay.getByText("Opening GitHub")).toBeVisible({
    timeout: LOADED,
  });
  await expect(page).toHaveURL(SOURCES);
  await shot(page, "o2-relay");
  await page.keyboard.press("Enter");

  await expect(relay.getByText("Opening Linear")).toBeVisible({
    timeout: LOADED,
  });
  await expect(
    relay.getByText("GitHub waiting on an organization owner")
  ).toBeVisible();
  await shot(page, "o2b-relay-approval");
  await relay.getByRole("button", { name: "Open now" }).click();

  const record = dialog(page);
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: LOADED });
  const slack = record.getByRole("region", { name: "Slack channels" });
  await expect(slack.getByText("4 of 7")).toBeVisible();
  for (const name of ["general", "random", "eng", "incidents"]) {
    await expect(slack.getByText(`# ${name}`)).toBeVisible();
  }
  await expect(
    record
      .getByRole("region", { name: "GitHub repositories" })
      .getByText("Waiting on an organization owner")
  ).toBeVisible();
  await expect(
    record.getByRole("region", { name: "Linear teams" }).getByText("All 3")
  ).toBeVisible();
  await shot(page, "o3-record");

  await slack.getByRole("button", { name: "Remove #random" }).click();
  await expect(slack.getByText("3 of 7")).toBeVisible();
  await slack.getByRole("button", { name: "Add channel" }).click();
  const search = page.getByRole("searchbox", { name: "Search channels" });
  await search.fill("billing");
  await expect(page.getByText("No channels match “billing”")).toBeVisible();
  await shot(page, "o3c-no-match");
  await search.fill("rel");
  await page.getByRole("checkbox", { name: RELEASES }).click();
  await shot(page, "o3b-add-channel");
  await page.keyboard.press("Escape");
  await expect(slack.getByText("4 of 7")).toBeVisible();

  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  await shot(page, "o4-live");
  expect(saved).toEqual([
    {
      path: "sources.slack.channels.save",
      body: {
        sourceId: "src_slack",
        channels: ["C_GENERAL", "C_ENG", "C_INCIDENTS", "C_RELEASES"],
      },
    },
    {
      path: "sources.linear.teams.save",
      body: {
        organizationId: "lin_acme",
        teamIds: ["t_ava", "t_des", "t_led"],
      },
    },
  ]);
  await record.getByRole("button", { name: "Open inbox" }).click();
  await expect(page).toHaveURL(INBOX);
  await expect(dialog(page)).toHaveCount(0);
});

test("a skipped source is left out and the relay keeps moving", async ({
  page,
}) => {
  await useOnboardingFixture(page, { github: "connected" });
  await page.goto("/");
  const pick = dialog(page);
  await pick
    .getByRole("button", { name: "Connect 3" })
    .click({ timeout: LOADED });
  await expect(pick.getByText("Opening GitHub")).toBeVisible({
    timeout: LOADED,
  });
  await pick.getByRole("button", { name: "Skip GitHub" }).click();
  await expect(pick.getByText("Opening Linear")).toBeVisible();
  await page.keyboard.press("Enter");
  const record = dialog(page);
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: LOADED });
  await expect(
    record.getByRole("region", { name: "GitHub repositories" })
  ).toHaveCount(0);
  await expect(
    record.getByRole("region", { name: "Linear teams" })
  ).toBeVisible();
});

test("the Sources grid picks unconnected providers and starts the same relay", async ({
  page,
}) => {
  await useOnboardingFixture(page);
  await skipOnboarding(page);
  await page.goto("/sources?view=grid");
  const slack = page.getByRole("button", { name: "Slack", exact: true });
  await slack.click({ timeout: LOADED });
  await page.getByRole("button", { name: "Linear", exact: true }).click();
  await expect(page.getByText("2 picked")).toBeVisible();
  await shot(page, "o5-sources-grid");
  await page.getByRole("button", { name: "Connect 2" }).click();
  await expect(dialog(page).getByText("Opening Linear")).toBeVisible({
    timeout: LOADED,
  });
});

for (const scheme of ["light", "dark"] as const) {
  test(`every source tile fits the dialog on a phone (${scheme})`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((theme) => {
      localStorage.setItem("theme", theme);
    }, scheme);
    await useOnboardingFixture(page);
    await page.goto("/");
    const pick = dialog(page);
    await expect(pick.getByRole("img", { name: "Jira soon" })).toBeVisible({
      timeout: LOADED,
    });
    const frame = await pick.boundingBox();
    const tiles = pick.locator("button[aria-pressed], [role=img]");
    expect(await tiles.count()).toBe(6);
    for (const box of await tiles.evaluateAll((all) =>
      all.map((tile) => tile.getBoundingClientRect().toJSON())
    )) {
      expect(box.left).toBeGreaterThanOrEqual(frame?.x ?? 0);
      expect(box.right).toBeLessThanOrEqual(
        (frame?.x ?? 0) + (frame?.width ?? 0)
      );
    }
    await page.screenshot({ path: info.outputPath(`o1-phone-${scheme}.png`) });
  });
}

test("with two sources to pick, the soon row still starts on its own line", async ({
  page,
}) => {
  await useOnboardingFixture(page, { linearConfigured: false });
  await page.goto("/");
  const pick = dialog(page);
  const notion = pick.getByRole("img", { name: "Notion soon" });
  await expect(notion).toBeVisible({ timeout: LOADED });
  await expect(pick.getByRole("button", { name: "Linear" })).toHaveCount(0);
  const slack = await pick.getByRole("button", { name: "Slack" }).boundingBox();
  const soon = await notion.boundingBox();
  expect(soon?.x).toBe(slack?.x);
  expect(soon?.y).toBeGreaterThan((slack?.y ?? 0) + (slack?.height ?? 0));
});

test("a member is asked to get an admin to connect sources", async ({
  page,
}) => {
  await useOnboardingFixture(page, { member: true });
  await page.goto("/");
  await expect(
    dialog(page).getByRole("heading", {
      name: "Ask an admin to connect your sources",
    })
  ).toBeVisible({ timeout: LOADED });
  await shot(page, "o1-member");
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Pick your sources" })
  ).toHaveCount(0);
});
