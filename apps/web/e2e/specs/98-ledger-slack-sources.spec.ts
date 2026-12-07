import { expect, type Page, test } from "@playwright/test";
import type { Source } from "@/ledger/api/contract/source";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with VITE_LEDGER_API_URL=/api/ledger"
);
test.setTimeout(120_000);

const API = "**/api/ledger/v1";
const SLACK_AUTHORIZE = "https://slack.com/oauth/v2/authorize?state=fixture";
const MADE_SOURCE_URL = /sources\/src_made_fixture/;

const source = (
  fields: Pick<Source, "id" | "kind" | "name" | "status" | "enabled">
): Source => ({
  ...fields,
  owner: { name: "Fixture Admin", id: "per_fixture" },
  visibility: "workspace",
  createdAt: "2026-12-06T10:00:00.000Z",
  webhook: {
    url: `https://example.invalid/webhooks/in/${fields.id}`,
    fields: [],
    secretHint: "",
  },
});

const SLACK = source({
  id: "src_slack_fixture",
  kind: "slack",
  name: "Example workspace",
  status: "disconnected",
  enabled: false,
});

async function useSlackFixture(page: Page) {
  let items: readonly Source[] = [SLACK];
  const calls: string[] = [];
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
  await page.route(`${API}/slack/start`, (route) => {
    calls.push("slack/start");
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
  expect(calls).toEqual(["slack/start"]);
});

test("a script URL from Slack's start is refused with a clear error", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    return dialog.dismiss();
  });
  await useSlackFixture(page);
  await page.route(`${API}/slack/start`, (route) =>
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
      .filter({ hasText: "Couldn’t reconnect. Try again." })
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
  const made = source({
    id: "src_made_fixture",
    kind: "webhook",
    name: "Webhook",
    status: "waiting",
    enabled: true,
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

for (const theme of ["light", "dark"] as const) {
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
}
