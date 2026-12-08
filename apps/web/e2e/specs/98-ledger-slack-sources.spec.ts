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
const SHIPPED = /shipped/;
const INCIDENTS = /incidents/;
const SOURCES_URL = /\/sources$/;
const CLOCK = /^\d{2}:\d{2}$/;
const TRIGGER_DMS = /send trigger DMs/;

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
    shared: true,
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
  await expect(page.getByRole("button", { name: "Edit channels" })).toHaveCount(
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
  await page.getByRole("button", { name: "Edit channels" }).click();
  const leads = page.getByRole("checkbox", { name: LEADS });
  await expect(leads).toBeEnabled();
  await expect(leads).toContainText("Members only");
  const partner = page.getByRole("checkbox", { name: PARTNER });
  await expect(partner).toBeChecked();
  await expect(partner).toContainText("Slack Connect");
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
      ["Avazal test actions", "Webhook actions"].map((name) =>
        page.getByRole("button", { name }).boundingBox()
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

const ORG_CHANNELS = [
  { id: "C_SHIPPED", name: "shipped", recorded: true, joined: true },
  { id: "C_INCIDENTS", name: "incidents", recorded: false, joined: false },
  { id: "C_PRS", name: "prs", recorded: false, joined: false },
  { id: "C_FEEDBACK", name: "feedback", recorded: false, joined: true },
];

const slackWith = (connected: boolean, organization: boolean) =>
  slackSource(
    { id: SLACK.id, name: "Avazal test", status: "live" },
    { connected, organization, people: 2 }
  );

async function useChannelDialog(
  page: Page,
  source: Source,
  { member = false }: { readonly member?: boolean } = {}
) {
  const connects = await usePersonalSlack(page, source);
  const saves: Record<string, unknown>[] = [];
  await page.route(`${API}/targets.list`, (route) =>
    route.fulfill({
      json: targetPage(
        route.request().postDataJSON().organization ? ORG_CHANNELS : CHANNELS
      ),
    })
  );
  await page.route(`${API}/targets.set`, (route) => {
    const body = route.request().postDataJSON();
    saves.push(body);
    return route.fulfill({ json: body });
  });
  if (member) {
    await asMember(page);
  }
  return { connects, saves };
}

const PERSONAL_ALERT = "Uses your personal Slack connection";
const ORGANIZATION_ALERT = "Uses the organization’s Slack bot";

test("with both connections the dialog opens on the entry point's tab and each tab saves only to its own connection", async ({
  page,
}) => {
  const { saves } = await useChannelDialog(page, slackWith(true, true));
  await page.goto(`/sources?source=${SLACK.id}&via=organization`);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Choose channels", { exact: true })
  ).toBeVisible();
  const organization = dialog.getByRole("radio", { name: "Organization" });
  await expect(organization).toBeChecked();
  await expect(organization).toContainText("1");
  await expect(dialog.getByRole("radio", { name: "Personal" })).toContainText(
    "3"
  );
  await expect(dialog.getByText(ORGANIZATION_ALERT)).toBeVisible();
  await expect(
    dialog.getByText("1 of 4 · saves to the organization bot")
  ).toBeVisible();
  await expect(dialog.getByRole("checkbox", { name: SHIPPED })).toContainText(
    "Joined"
  );
  const incidents = dialog.getByRole("checkbox", { name: INCIDENTS });
  await expect(incidents).not.toContainText("Will join");
  await incidents.click();
  await expect(incidents).toContainText("Will join");
  await dialog.getByRole("radio", { name: "Personal" }).click();
  await expect(dialog.getByText(PERSONAL_ALERT)).toBeVisible();
  await expect(dialog.getByText(ORGANIZATION_ALERT)).toBeHidden();
  await expect(
    dialog.getByText("3 of 4 · saves to your connection")
  ).toBeVisible();
  await dialog.getByRole("radio", { name: "Organization" }).click();
  await expect(incidents).toBeChecked();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(dialog).toBeHidden();
  expect(saves).toEqual([
    {
      sourceId: SLACK.id,
      ids: ["C_SHIPPED", "C_INCIDENTS"],
      organization: true,
    },
  ]);
});

test("saving the personal tab never touches the organization bot", async ({
  page,
}) => {
  const { saves } = await useChannelDialog(page, slackWith(true, true));
  await page.goto(`/sources/${SLACK.id}`);
  await page.getByRole("button", { name: "Edit channels" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: "Personal" })).toBeChecked();
  await dialog.getByRole("checkbox", { name: LEADS }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(saves).toHaveLength(1);
  expect(saves[0]).not.toHaveProperty("organization");
  expect(saves[0]?.ids).toContain("C_LEADS");
});

test("an admin with only their own Slack is offered the organization bot on its tab", async ({
  page,
}) => {
  const { connects } = await useChannelDialog(page, slackWith(true, false));
  await page.goto(`/sources/${SLACK.id}`);
  await page.getByRole("button", { name: "Edit channels" }).click();
  const dialog = page.getByRole("dialog");
  const organization = dialog.getByRole("radio", { name: "Organization" });
  await expect(organization).toContainText("Off");
  await organization.click();
  await expect(
    dialog.getByText("Record public channels for everyone")
  ).toBeVisible();
  await expect(
    dialog.getByText("Slack shows “Avazal joined” in each channel you pick")
  ).toBeVisible();
  await expect(dialog.getByText(TRIGGER_DMS)).toBeVisible();
  await dialog
    .getByRole("button", { name: "Connect for organization" })
    .click();
  await expect(page).toHaveURL(SLACK_AUTHORIZE);
  expect(connects).toEqual([
    { kind: "slack", id: SLACK.id, organization: true },
  ]);
});

test("an admin with only the organization bot is offered their own Slack on its tab", async ({
  page,
}) => {
  const { connects } = await useChannelDialog(page, slackWith(false, true));
  await page.goto(`/sources?source=${SLACK.id}&via=organization`);
  const dialog = page.getByRole("dialog");
  const personal = dialog.getByRole("radio", { name: "Personal" });
  await expect(personal).toContainText("Off");
  await personal.click();
  await expect(dialog.getByText("Add the channels you’re in")).toBeVisible();
  await expect(
    dialog.getByText("Nothing is posted and no app joins your channels")
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Connect your Slack" }).click();
  await expect(page).toHaveURL(SLACK_AUTHORIZE);
  expect(connects).toEqual([{ kind: "slack", id: SLACK.id }]);
});

test("a member edits only their own connection, without tabs", async ({
  page,
}) => {
  const { saves } = await useChannelDialog(page, slackWith(true, true), {
    member: true,
  });
  await page.goto(`/sources/${SLACK.id}`);
  await page.getByRole("button", { name: "Edit channels" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(PERSONAL_ALERT)).toBeVisible();
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(saves).toEqual([
    { sourceId: SLACK.id, ids: ["C_ALERTS", "C_ENG", "C_PARTNER"] },
  ]);
});

const DIALOG_STATES = [
  { name: "both-personal", source: slackWith(true, true), tab: "Personal" },
  {
    name: "both-organization",
    source: slackWith(true, true),
    tab: "Organization",
  },
  {
    name: "personal-only-organization-tab",
    source: slackWith(true, false),
    tab: "Organization",
  },
  {
    name: "organization-only-personal-tab",
    source: slackWith(false, true),
    tab: "Personal",
  },
  {
    name: "member-personal-only",
    source: slackWith(true, false),
    member: true,
  },
] as const;

for (const theme of ["light", "dark"] as const) {
  for (const state of DIALOG_STATES) {
    test(`captures the channel dialog ${state.name} in ${theme}`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme
      );
      await useChannelDialog(page, state.source, {
        member: "member" in state,
      });
      await page.goto(
        state.source.kind === "slack" && state.source.slack.connected
          ? `/sources/${SLACK.id}`
          : `/sources?source=${SLACK.id}&via=organization`
      );
      if (state.source.kind === "slack" && state.source.slack.connected) {
        await page.getByRole("button", { name: "Edit channels" }).click();
      }
      const dialog = page.getByRole("dialog");
      if ("tab" in state) {
        await dialog.getByRole("radio", { name: state.tab }).click();
      }
      if (state.name === "both-organization") {
        await dialog.getByRole("checkbox", { name: INCIDENTS }).click();
      }
      await page.evaluate(() => document.fonts.ready);
      await dialog.screenshot({
        path: testInfo.outputPath(`dialog-${state.name}-${theme}.png`),
      });
    });
  }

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
    await page.getByRole("button", { name: "Edit channels" }).click();
    await expect(page.getByRole("checkbox", { name: LEADS })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-personal-channels-${theme}.png`),
    });
  });
}
