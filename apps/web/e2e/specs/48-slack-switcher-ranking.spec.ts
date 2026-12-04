import { expect, type Page, test } from "@playwright/test";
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

const BOT = "U0MINTLIFY";
const DM = "D0MINTLIFY";
const CHANNEL = "C0MINTLIFY";
const CHANNEL_ROW = /autumn-mintlify\s*Channel/;
const BOT_ROW = /mintlify\s*Direct message/;

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string };
  }[];
}

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/user", {
    id: BOT,
    name: "mintlify",
    realName: "mintlify",
    isBot: true,
  });
  await slackControl("/conversation", {
    id: DM,
    kind: "im",
    members: [SLACK.alice, BOT],
  });
  await slackControl("/conversation", {
    id: CHANNEL,
    kind: "public_channel",
    name: "autumn-mintlify",
    members: [SLACK.alice, BOT],
  });
  await slackControl("/post", {
    channel: DM,
    user: BOT,
    text: "Docs deployed",
  });
  await slackControl("/post", {
    channel: CHANNEL,
    user: BOT,
    text: "Build ok",
  });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    const synced = sidebar.rows.map((row) => row.conversation.externalId);
    expect(synced).toEqual(expect.arrayContaining([DM, CHANNEL]));
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

const openNewTab = async (page: Page) => {
  await page.goto("/w");
  await page.evaluate(() =>
    localStorage.setItem(
      "avazal:tabs:v1",
      JSON.stringify([{ id: "calendar", kind: "section" }])
    )
  );
  await page.goto("/w/calendar");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
  const tab = page.locator('[data-tab-id="calendar"]');
  await tab.hover();
  await tab.locator("[data-tab-close]").click();
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
};

test("search lists a channel before a bot's DM unless the bot is named exactly", async ({
  page,
}, info) => {
  await openNewTab(page);
  const search = page.getByRole("combobox", { name: "Search commands" });
  const results = page.locator('[data-design="new-tab-search-results"]');
  const labels = results.getByRole("option");
  await search.fill("mint");
  await expect(labels).toHaveText([CHANNEL_ROW, BOT_ROW]);
  await page.screenshot({ path: info.outputPath("switcher-light.png") });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({ path: info.outputPath("switcher-dark.png") });
  await search.fill("mintlify");
  await expect(labels.first()).toHaveText(BOT_ROW);
});
