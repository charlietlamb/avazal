import { expect, type Page, test } from "@playwright/test";
import type { Source } from "@/ledger/api/contract/source";
import {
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

async function usePersonalSlack(page: Page, source: Source) {
  const connects: unknown[] = [];
  await page.route(`${API}/sources.catalog`, (route) =>
    route.fulfill({ json: catalogOf("webhook", "slack") })
  );
  await page.route(`${API}/sources.list`, (route) =>
    route.fulfill({ json: { items: [source] } })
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
  await expect(leads).toContainText("4 members · Members only");
  await expect(page.getByRole("checkbox", { name: PARTNER })).toBeChecked();
});

test("an admin connects Slack for the organization beside their own Slack", async ({
  page,
}) => {
  const connects = await usePersonalSlack(page, SHARED_SLACK);
  await page.goto("/sources");
  await expect(
    page.getByRole("button", { name: "Connect your Slack" })
  ).toBeVisible();
  await page.getByRole("button", { name: "Connect for organization" }).click();
  await expect(page).toHaveURL(SLACK_AUTHORIZE);
  expect(connects).toEqual([
    { kind: "slack", id: SLACK.id, organization: true },
  ]);
});

test("a member is never offered the organization connection", async ({
  page,
}) => {
  await usePersonalSlack(page, SHARED_SLACK);
  await page.route(`${API}/settings.get`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), role: "member" },
    });
  });
  await page.goto("/sources");
  await expect(
    page.getByRole("button", { name: "Connect your Slack" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Connect for organization" })
  ).toHaveCount(0);
});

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
    page.getByText("Slack shows “Avazal joined” in each channel you pick")
  ).toBeVisible();
  expect(targets).toContainEqual(
    expect.objectContaining({ sourceId: SLACK.id, organization: true })
  );
});

for (const theme of ["light", "dark"] as const) {
  test(`captures personal and organization Slack connect in ${theme}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await usePersonalSlack(page, SHARED_SLACK);
    await page.goto("/sources");
    await expect(
      page.getByRole("button", { name: "Connect for organization" })
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-both-connect-${theme}.png`),
    });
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
    await page.getByRole("button", { name: "Edit channels" }).click();
    await expect(page.getByRole("checkbox", { name: LEADS })).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`slack-personal-channels-${theme}.png`),
    });
  });
}
