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

const COMPLETED_1 = /Completed 1/;
interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: {
      readonly externalId: string;
      readonly id: string;
    };
  }[];
}

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

type ListCells = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const ROW = '[data-design="todo-row"]';
const RENAMED = "Ship the sheet after the parity run";

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };

const seedList = () =>
  slackControl<SeededList>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col2", name: "Assignee", type: "todo_assignee" },
      { id: "Col3", name: "Due date", type: "todo_due_date" },
    ],
    items: [
      {
        fields: {
          Col0: { text: "Ship the sheet" },
          Col1: { checkbox: false },
          Col2: { user: [SLACK.bob] },
          Col3: { date: ["2026-11-20"] },
        },
      },
      {
        fields: {
          Col0: { text: "Write the parity report" },
          Col1: { checkbox: true },
          Col2: { user: [SLACK.alice] },
        },
      },
    ],
  });

const cellsOf = (itemId: string) =>
  slackControl<ListCells | null>(`/list-item?list=${list.id}&item=${itemId}`);

const openList = async (page: Page) => {
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
  );
  await expect(page.locator(ROW).first()).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const mode = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(mode).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    generalId =
      sidebar.rows.find((row) => row.conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  list = await seedList();
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("a Slack list opens as the sheet with open and done counts from Slack", async ({
  page,
}) => {
  await openList(page);
  await expect(
    page.locator('[data-design="todo-toolbar"] > span.tabular-nums')
  ).toHaveText("1 open · 1 done");
  await expect(page.locator(ROW)).toHaveCount(1);
  await page.getByRole("button", { name: COMPLETED_1 }).click();
  await expect(page.locator(ROW)).toHaveCount(2);
});

test("checking an item writes the done column to Slack and holds the row", async ({
  page,
}) => {
  await openList(page);
  const [itemId = ""] = list.itemIds;
  await page
    .locator(ROW)
    .filter({ hasText: "Ship the sheet" })
    .getByRole("button", { name: "Mark done" })
    .click();
  await expect(page.getByText("Moved to Completed")).toBeVisible();
  await expect(async () => {
    expect((await cellsOf(itemId))?.Col1).toEqual(
      expect.objectContaining({ checkbox: true })
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(async () => {
    expect((await cellsOf(itemId))?.Col1).toEqual(
      expect.objectContaining({ checkbox: false })
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

test("renaming from the pane writes the title to Slack", async ({ page }) => {
  await openList(page);
  const [itemId = ""] = list.itemIds;
  await page.getByRole("button", { name: "Ship the sheet" }).click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane).toContainText("Item 1 of 2");
  await pane.getByRole("button", { name: "Ship the sheet" }).click();
  await page.getByRole("textbox", { name: "Rename item" }).fill(RENAMED);
  await page.keyboard.press("Enter");
  await expect(page.locator(ROW).filter({ hasText: RENAMED })).toBeVisible();
  await expect(async () => {
    expect(JSON.stringify(await cellsOf(itemId))).toContain(RENAMED);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});
