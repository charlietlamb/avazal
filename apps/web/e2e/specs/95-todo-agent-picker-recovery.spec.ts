import { AGENT_CHOICES_PATH } from "@avazal/schema/agents/connections/connections-api";
import { expect, type Page, test } from "@playwright/test";
import { AGENTS } from "../../src/components/dev/chat/backends/fixture-agents";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const TITLE = "Check the Agent picker";
const SHARED = `**${AGENT_CHOICES_PATH}`;
const LEGACY = /\/lists\/[^/]+\/agents\/choices$/;
const RETRY = /Couldn’t load agents.*Retry/;
const CAPTAIN = /Ada.*acme\/web/;
const AUTOMATIC = /^Automatic/;

let workspaceId = "";
let conversationId = "";
let listId = "";

const open = async (page: Page) => {
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${conversationId}&panel=list:${listId}`
  );
  await page.getByRole("button", { name: TITLE, exact: true }).click();
  await page
    .getByRole("button", { name: "Pick an agent", exact: true })
    .click();
  await page.getByRole("button", { name: "Choose agent", exact: true }).click();
  return page.getByRole("textbox", { name: "Agent, captain or project…" });
};

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 1000 } });

test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  await disconnectSlack(browser);
  await prepareChat(browser);
  const list = await slackControl<{ id: string }>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
    ],
    items: [{ fields: { Col0: { text: TITLE } } }],
  });
  listId = list.id;
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    expect(response.ok()).toBe(true);
    const {
      rows,
    }: {
      rows: { conversation: { externalId: string; id: string } }[];
    } = await response.json();
    conversationId =
      rows.find(({ conversation }) => conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(conversationId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const field = await page.request.post(
    `/v1/chat/conversations/${conversationId}/lists/${listId}/fields`,
    { data: { kind: "agent", name: "Agent" } }
  );
  expect(field.ok(), await field.text()).toBe(true);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an older API uses only the active list's choices and retries without closing search", async ({
  page,
}, info) => {
  const release = Promise.withResolvers<void>();
  const reads: string[] = [];
  let recovered = false;
  await page.route(SHARED, (route) => route.fulfill({ status: 404 }));
  await page.route(LEGACY, async (route) => {
    reads.push(new URL(route.request().url()).pathname);
    if (recovered) {
      await route.fulfill({ json: [AGENTS.ada] });
    } else {
      await release.promise;
      await route.fulfill({ status: 403 });
    }
  });
  const search = await open(page);
  const menu = page.getByRole("menu");
  await expect(
    menu.getByRole("menuitemcheckbox", { name: AUTOMATIC })
  ).toHaveAttribute("aria-checked", "true");
  await search.fill("a");
  await expect(menu.getByRole("status")).toHaveText("Loading agents…");
  release.resolve();
  const retry = menu.getByRole("menuitem", { name: RETRY });
  await expect(retry).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate((dark) => {
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    }, theme === "dark");
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`agent-picker-retry-${theme}.png`),
    });
  }
  await search.press("Enter");
  await expect(retry).toBeVisible();
  const beforeRetry = reads.length;
  recovered = true;
  await retry.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("a");
  await expect(
    menu.getByRole("menuitemcheckbox", { name: CAPTAIN })
  ).toBeVisible();
  await search.fill("unmatched");
  await expect(menu.getByRole("status")).toHaveText("No matches");
  await search.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Choose agent", exact: true }).click();
  await expect(
    menu.getByRole("menuitemcheckbox", { name: CAPTAIN })
  ).toBeVisible();
  const legacyPath = `/v1/chat/conversations/${conversationId}/lists/${listId}/agents/choices`;
  expect(reads.length).toBe(beforeRetry + 1);
  expect([...new Set(reads)]).toEqual([legacyPath]);
});

test("a successful empty directory is not a search miss or a legacy endpoint", async ({
  page,
}) => {
  await page.route(SHARED, (route) => route.fulfill({ json: [] }));
  const legacy: string[] = [];
  await page.route(LEGACY, (route) => {
    legacy.push(route.request().url());
    return route.abort();
  });
  const search = await open(page);
  const status = page.getByRole("menu").getByRole("status");
  await expect(status).toHaveText("No agents available");
  await search.fill("a");
  await expect(status).toHaveText("No agents available");
  expect(legacy).toEqual([]);
});
