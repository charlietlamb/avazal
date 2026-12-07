import { expect, type Page, test } from "@playwright/test";
import type { Source } from "@/ledger/api/contract/source";
import {
  appSource,
  catalogOf,
  slackSource,
  targetPage,
  webhookSource,
} from "../ledger/support/source-fixtures";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL=/api/ledger"
);
test.setTimeout(120_000);

const API = "**/api/ledger/v1";
const SLACK_AUTHORIZE = "https://slack.com/oauth/v2/authorize?state=fixture";
const MADE_SOURCE_URL = /sources\/src_made_fixture/;
const LEADS = /leads/;
const PARTNER = /partner-acme/;
const SOURCES_URL = /\/sources$/;
const CLOCK = /^\d{2}:\d{2}$/;

const SLACK = slackSource({
  id: "src_slack_fixture",
  name: "Example workspace",
  status: "disconnected",
});

async function useSlackFixture(page: Page) {
  let items: readonly Source[] = [SLACK];
  const calls: string[] = [];
  await page.route(`${API}/sources.catalog`, (route) =>
    route.fulfill({ json: catalogOf("webhook", "slack") })
  );
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items } })
  );
  await page.route(`${API}/sources.update`, (route) => {
    calls.push("sources.update");
    return route.fulfill({
      status: 409,
      json: { _tag: "SlackReinstallRequired", hint: "Reinstall" },
    });
  });
  await page.route(`${API}/sources.connect`, (route) => {
    calls.push(route.request().postDataJSON().kind);
    return route.fulfill({ json: { url: SLACK_AUTHORIZE } });
  });
  await page.route(SLACK_AUTHORIZE, (route) => {
    items = [{ ...SLACK, status: "waiting", enabled: true }];
    return route.fulfill({
      status: 303,
      headers: {
        location: `${new URL(page.url()).origin}/sources?slack=connected&source=${SLACK.id}`,
      },
    });
  });
  return calls;
}

test("reconnecting a Slack source Slack uninstalled goes through Slack's install and lands connected", async ({
  page,
}) => {
  const calls = await useSlackFixture(page);
  await page.goto("/sources");
  await expect(page.getByText("Disconnected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reconnect", exact: true }).click();
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "Slack connected" })
  ).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Disconnected", { exact: true })).toHaveCount(0);
  expect(calls).toEqual(["slack"]);
});

test("a Slack workspace another Avazal workspace holds names the Slack workspace and the way out", async ({
  page,
}) => {
  await useSlackFixture(page);
  await page.goto("/sources?slack=conflict&team=Autumn");
  const toast = page
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Autumn is linked to a different Avazal workspace" });
  await expect(toast).toBeVisible();
  await expect(toast).toContainText(
    "Disconnect it in that Avazal workspace, or pick another workspace on Slack’s screen."
  );
  await expect(page).toHaveURL(SOURCES_URL);
});

test("a script URL from Slack's connect is refused with a clear error", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    return dialog.dismiss();
  });
  await useSlackFixture(page);
  await page.route(`${API}/sources.connect`, (route) =>
    route.fulfill({ json: { url: "javascript:alert(document.domain)" } })
  );
  await page.goto("/sources");
  const reconnect = page.getByRole("button", {
    name: "Reconnect",
    exact: true,
  });
  await reconnect.click();
  await expect(
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Couldn’t open Slack" })
  ).toBeVisible();
  await expect(reconnect).toBeEnabled();
  expect(dialogs).toEqual([]);
});

test("a failed Webhook create says so and lets you try again", async ({
  page,
}) => {
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.route(`${API}/sources.create`, (route) =>
    route.fulfill({ status: 500, json: { _tag: "StoreUnavailable" } })
  );
  await page.goto("/sources");
  await page.getByRole("button", { name: "Add source" }).click();
  const tile = page.getByRole("button", { name: "Webhook", exact: true });
  await tile.click();
  await expect(
    page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Couldn’t add the source. Try again." })
  ).toBeVisible();
  await expect(tile).toBeEnabled();
});

test("a double click on the Webhook tile creates one source", async ({
  page,
}) => {
  const created: unknown[] = [];
  const made = webhookSource({
    id: "src_made_fixture",
    name: "Webhook",
    status: "waiting",
  });
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: created.length > 0 ? [made] : [] } })
  );
  await page.route(`${API}/sources.get`, (route) =>
    route.fulfill({ json: made })
  );
  await page.route(`${API}/deliveries.list`, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.route(`${API}/sources.create`, async (route) => {
    created.push(route.request().postDataJSON());
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.fulfill({
      status: 201,
      json: { ...made, secret: "whsec_fixture" },
    });
  });
  await page.goto("/sources");
  await page.getByRole("button", { name: "Add source" }).click();
  await page.getByRole("button", { name: "Webhook", exact: true }).dblclick();
  await expect(page).toHaveURL(MADE_SOURCE_URL);
  expect(created).toHaveLength(1);
});

const sharedSlack = (connected: boolean) =>
  slackSource(
    { id: SLACK.id, name: "Avazal test", status: "live" },
    { connected, people: 2 }
  );

const SHARED_SLACK = sharedSlack(false);

const CHANNELS = [
  { id: "C_ALERTS", name: "alerts", recorded: true, members: 12 },
  { id: "C_ENG", name: "eng", recorded: true, members: 9 },
  {
    id: "C_LEADS",
    name: "leads",
    recorded: false,
    members: 4,
    restricted: true,
  },
  {
    id: "C_PARTNER",
    name: "partner-acme",
    recorded: true,
    members: 18,
    restricted: true,
  },
];

async function usePersonalSlack(
  page: Page,
  source: Source,
  others: readonly Source[] = []
) {
  const connects: unknown[] = [];
  await page.route(`${API}/sources.catalog`, (route) =>
    route.fulfill({ json: catalogOf("webhook", "slack") })
  );
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: [source, ...others] } })
  );
  await page.route(`${API}/sources.get`, (route) =>
    route.fulfill({ json: source })
  );
  await page.route(`${API}/deliveries.list`, (route) =>
    route.fulfill({ json: { items: [] } })
  );
  await page.route(`${API}/targets.list`, (route) =>
    route.fulfill({ json: targetPage(CHANNELS) })
  );
  await page.route(`${API}/sources.connect`, (route) => {
    connects.push(route.request().postDataJSON());
    return route.fulfill({ json: { url: SLACK_AUTHORIZE } });
  });
  await page.route(SLACK_AUTHORIZE, (route) =>
    route.fulfill({ status: 200, body: "Slack" })
  );
  return connects;
}

test("a member whose teammates record Slack connects their own Slack from the source", async ({
  page,
}) => {
  const connects = await usePersonalSlack(page, SHARED_SLACK);
  await page.goto(`/sources/${SLACK.id}`);
  await expect(page.getByText("Channel members only")).toBeVisible();
  await expect(page.getByText("2 people")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit your channels" })).toHaveCount(
    0
  );
  await page.getByRole("button", { name: "Connect your Slack" }).click();
  await expect(page).toHaveURL(SLACK_AUTHORIZE);
  expect(connects).toEqual([{ kind: "slack", id: SLACK.id }]);
});

test("a connected member can choose members-only private and Slack Connect channels", async ({
  page,
}) => {
  await usePersonalSlack(page, sharedSlack(true));
  await page.goto(`/sources/${SLACK.id}`);
  await page.getByRole("button", { name: "Edit your channels" }).click();
  const leads = page.getByRole("checkbox", { name: LEADS });
  await expect(leads).toBeEnabled();
  await expect(leads).toContainText("4 members · Members only");
  await expect(page.getByRole("note")).toHaveText(
    "Uses your personal Slack connection. Channels won’t be notified when you add them."
  );
  await expect(page.getByRole("checkbox", { name: PARTNER })).toBeChecked();
});

test("an admin connects Slack for the organization beside their own Slack", async ({
  page,
}) => {
  const connects = await usePersonalSlack(page, SHARED_SLACK);
  await page.goto(`/sources/${SLACK.id}`);
  await expect(
    page.getByRole("button", { name: "Connect your Slack" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Connect for organization" })
  ).toBeVisible();
  await page.goto("/sources");
  await expect(
    page.getByRole("button", { name: "Connect your Slack" })
  ).toHaveText("Connect");
  await page.getByRole("button", { name: "Avazal test actions" }).click();
  await page
    .getByRole("menuitem", { name: "Connect for organization" })
    .click();
  await expect(page).toHaveURL(SLACK_AUTHORIZE);
  expect(connects).toEqual([
    { kind: "slack", id: SLACK.id, organization: true },
  ]);
});

const asMember = (page: Page) =>
  page.route(`${API}/settings.get`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), role: "member" },
    });
  });

test("a member is never offered the organization connection", async ({
  page,
}) => {
  await usePersonalSlack(page, SHARED_SLACK);
  await asMember(page);
  await page.goto("/sources");
  await expect(
    page.getByRole("button", { name: "Connect your Slack" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Connect for organization" })
  ).toHaveCount(0);
});

const LAST_EVENT = {
  at: "2026-12-07T18:57:00.000Z",
  title: "Message in #shipped",
};

const withEvent = (source: Source): Source => ({
  ...source,
  lastEvent: LAST_EVENT,
});

const NEIGHBOURS = [
  appSource({
    account: "useautumn",
    installationId: "4242",
    lastEvent: LAST_EVENT,
    manageUrl:
      "https://github.com/organizations/useautumn/settings/installations/4242",
    repositories: 31,
    status: "live",
  }),
  webhookSource({
    id: "src_hook_fixture",
    name: "Webhook",
    status: "disconnected",
  }),
];

const right = (box: { x: number; width: number } | null) =>
  (box?.x ?? 0) + (box?.width ?? 0);

for (const width of [1440, 1024]) {
  test(`a Slack row keeps its time, status and menu in line with other rows at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await usePersonalSlack(page, withEvent(SHARED_SLACK), NEIGHBOURS);
    await page.goto("/sources");
    const connect = page.getByRole("button", { name: "Connect your Slack" });
    await expect(connect).toBeVisible();
    const times = await page.getByText(CLOCK).all();
    expect(times).toHaveLength(2);
    const [slackTime, githubTime] = await Promise.all(
      times.map((time) => time.boundingBox())
    );
    expect(slackTime?.x).toBe(githubTime?.x);
    for (const action of [
      connect,
      page.getByRole("button", { name: "Reconnect", exact: true }),
    ]) {
      expect((await action.boundingBox())?.x).toBeGreaterThanOrEqual(
        right(slackTime)
      );
    }
    const [slackLive, githubLive] = await Promise.all(
      (await page.getByText("Live", { exact: true }).all()).map((live) =>
        live.boundingBox()
      )
    );
    expect(right(slackLive)).toBe(right(githubLive));
    const menus = await Promise.all(
      ["Avazal test actions", "useautumn actions", "Webhook actions"].map(
        (name) => page.getByRole("button", { name }).boundingBox()
      )
    );
    expect(new Set(menus.map((menu) => menu?.x)).size).toBe(1);
  });
}

const SLACK_STATES = {
  member: sharedSlack(false),
  admin: sharedSlack(false),
  personal: sharedSlack(true),
  organization: slackSource(
    { id: SLACK.id, name: "Avazal test", status: "live" },
    { connected: false, organization: true, people: 2 }
  ),
  revoked: slackSource({
    id: SLACK.id,
    name: "Avazal test",
    status: "revoked",
  }),
} as const;

for (const theme of ["light", "dark"] as const) {
  for (const [state, source] of Object.entries(SLACK_STATES)) {
    test(`captures Slack ${state} in list, grid and detail in ${theme}`, async ({
      page,
    }, testInfo) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await usePersonalSlack(page, withEvent(source), NEIGHBOURS);
      if (state === "member") {
        await asMember(page);
      }
      for (const width of [1440, 1024]) {
        await page.setViewportSize({ width, height: 640 });
        for (const [view, path] of [
          ["list", "/sources"],
          ["grid", "/sources?view=grid"],
          ["detail", `/sources/${SLACK.id}`],
        ] as const) {
          await page.goto(path);
          await expect(page.getByText("Avazal test").first()).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({
            path: testInfo.outputPath(`${state}-${view}-${width}-${theme}.png`),
          });
        }
      }
    });
  }
}

test("the organization picker says Slack shows Avazal joining each channel", async ({
  page,
}) => {
  const targets: unknown[] = [];
  await usePersonalSlack(page, SHARED_SLACK);
  await page.route(`${API}/targets.list`, (route) => {
    targets.push(route.request().postDataJSON());
    return route.fulfill({ json: targetPage(CHANNELS.slice(0, 2)) });
  });
  await page.goto(`/sources?source=${SLACK.id}&via=organization`);
  await expect(
    page.getByText("Choose channels for the organization")
  ).toBeVisible();
  await expect(
    page.getByText(
      "Uses the organization’s Slack bot. The Avazal app will visibly join these channels."
    )
  ).toBeVisible();
  expect(targets).toContainEqual(
    expect.objectContaining({ sourceId: SLACK.id, organization: true })
  );
});

for (const theme of ["light", "dark"] as const) {
  test(`captures the organization Slack channel picker in ${theme}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await usePersonalSlack(page, SHARED_SLACK);
    await page.goto(`/sources?source=${SLACK.id}&via=organization`);
    await expect(
      page.getByText("Choose channels for the organization")
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-organization-channels-${theme}.png`),
    });
  });

  test(`captures a disconnected Slack source in ${theme}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await useSlackFixture(page);
    await page.goto("/sources");
    await expect(page.getByText("Disconnected", { exact: true })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-disconnected-${theme}.png`),
    });
  });

  test(`captures personal Slack in ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await usePersonalSlack(page, SHARED_SLACK);
    await page.goto(`/sources/${SLACK.id}`);
    await expect(page.getByText("Channel members only")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-personal-connect-${theme}.png`),
    });
    await usePersonalSlack(page, sharedSlack(true));
    await page.reload();
    await page.getByRole("button", { name: "Edit your channels" }).click();
    await expect(page.getByRole("checkbox", { name: LEADS })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-personal-channels-${theme}.png`),
    });
  });
}
