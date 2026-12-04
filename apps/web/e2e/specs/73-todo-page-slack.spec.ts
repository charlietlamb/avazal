import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

interface Posted {
  readonly channel: string;
  readonly ts: string;
}

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

const TODO = "Fix tiny leftover balances on used-up grants";
const ASK =
  "are there floating point issues we should know about? one grant still shows 0.00000002";
const REPRO = "Repro branch is up, the Postgres test fails today.";
const ROUNDING = "Rounding at the grant boundary should fix both views.";
const ESTIMATE_EDITS = /changed\s*2 fields.*Estimate.*Estimate/;

let workspaceId = "";
let conversationId = "";
let listId = "";
let itemId = "";

const permalink = (posted: Posted) =>
  `https://fake.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`;

const openPage = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${conversationId}&panel=list:${listId}`
  );
  const row = page.locator(`[data-row="${itemId}"]`);
  await expect(row).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await row.hover();
  await row.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Open page" }).click();
  await expect(chatSidebar(page)).toBeVisible();
  return page.locator("[data-design=todo-page-activity]");
};

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 1000 },
});
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  const posted = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: ASK,
    user: SLACK.alice,
  });
  const list = await slackControl<SeededList>("/list", {
    title: "Grants",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col4", name: "Message", type: "message" },
    ],
    items: [
      {
        fields: {
          Col0: { text: TODO },
          Col1: { checkbox: false },
          Col4: { message: [{ value: permalink(posted) }] },
        },
        comments: [
          { user: SLACK.bob, text: REPRO },
          { user: SLACK.alice, text: ROUNDING },
        ],
      },
    ],
  });
  listId = list.id;
  itemId = list.itemIds[0] ?? "";
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: listId,
    label: "Grants",
  });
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
  const lists = `/v1/chat/conversations/${conversationId}/lists/${listId}`;
  const field = await page.request.post(`${lists}/fields`, {
    data: { kind: "number", name: "Estimate" },
  });
  expect(field.ok(), await field.text()).toBe(true);
  const { id: fieldId }: { readonly id: string } = await field.json();
  for (const value of [3, 5]) {
    const written = await page.request.patch(`${lists}/items/${itemId}`, {
      data: { fieldId, value: { _tag: "Number", value } },
    });
    expect(written.ok(), await written.text()).toBe(true);
  }
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`the to-do page shows its Slack message, comments and recorded edits · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    const activity = await openPage(page);
    await expect(activity).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    const message = page.locator("[data-design=todo-page-message]");
    await expect(message).toContainText(ASK, { timeout: SYNC_TIMEOUT_MS });
    await expect(message.getByText("Couldn’t load this message.")).toHaveCount(
      0
    );
    await expect(activity.getByText(REPRO)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(activity.getByText(ROUNDING)).toBeVisible();
    await expect(activity.getByText("Couldn’t load comments.")).toHaveCount(0);
    await expect(activity.locator("[data-design=todo-page-change]")).toHaveText(
      [ESTIMATE_EDITS]
    );
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-page-slack-activity-${theme}.png`),
    });

    await activity.getByRole("tab", { name: "Changes" }).click();
    await expect(
      activity.locator("[data-design=todo-page-change-row]")
    ).toHaveCount(2);
    await expect(message).toHaveCount(0);
    await expect(
      page.locator("[data-design=todo-page-description]")
    ).toHaveCount(0);
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath(`todo-page-slack-changes-${theme}.png`),
    });
  });
}
