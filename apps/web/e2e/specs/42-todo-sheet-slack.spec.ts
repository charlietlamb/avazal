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

interface Posted {
  readonly channel: string;
  readonly ts: string;
}

type ListCells = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const ROW = '[data-design="todo-row"]';
const TITLES = `${ROW} [data-design="todo-title"] button[data-cell]`;
const HEADERS = '[data-design="todo-columns"] th';
const OPEN_2 = /Open\s*2/;
const COMPLETED_1 = /Completed\s*1/;
const ASSIGNED = /Assigned to me/;
const PINNED_TEXT = "The parity run is booked for Friday";

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };
let message: Posted = { channel: "", ts: "" };

const permalink = (posted: Posted) =>
  `https://fake.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`;

const seedList = (posted: Posted) =>
  slackControl<SeededList>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col2", name: "Assignee", type: "todo_assignee" },
      { id: "Col3", name: "Due date", type: "todo_due_date" },
      { id: "Col4", name: "Message", type: "message" },
    ],
    items: [
      {
        fields: {
          Col0: { text: "Ship the sheet" },
          Col1: { checkbox: false },
          Col2: { user: [SLACK.alice] },
          Col3: { date: ["2026-11-20"] },
          Col4: { message: [{ value: permalink(posted) }] },
        },
      },
      {
        fields: {
          Col0: { text: "Book the parity run" },
          Col1: { checkbox: false },
          Col2: { user: [SLACK.alice] },
        },
      },
      {
        fields: {
          Col0: { text: "Write the parity report" },
          Col1: { checkbox: true },
          Col2: { user: [SLACK.bob] },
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
  await expect(page.locator(TITLES).first()).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
};

const row = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title });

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
      sidebar.rows.find(
        (entry) => entry.conversation.externalId === SLACK.general
      )?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  message = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: PINNED_TEXT,
    user: SLACK.alice,
  });
  list = await seedList(message);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("rows follow Slack position and columns follow each view", async ({
  page,
}) => {
  await openList(page);
  await expect(page.getByRole("tab", { name: OPEN_2 })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  await expect(page.locator(TITLES)).toHaveText([
    "Ship the sheet",
    "Book the parity run",
  ]);
  await expect(page.locator(HEADERS)).toContainText([
    "Todo",
    "Assignee",
    "Due date",
    "Message",
  ]);
  await page.getByRole("tab", { name: ASSIGNED }).click();
  await expect(page.locator(TITLES)).toHaveText([
    "Ship the sheet",
    "Book the parity run",
  ]);
  await page
    .getByRole("button", { name: "Remove Due date, soonest first" })
    .click();
  await expect(page.locator(TITLES)).toHaveText([
    "Book the parity run",
    "Ship the sheet",
  ]);
  await expect(page.locator(HEADERS)).toContainText([
    "Todo",
    "Due date",
    "Assignee",
  ]);
  await expect(
    page.locator(HEADERS).filter({ hasText: "Message" })
  ).toHaveCount(0);
  await page.getByRole("tab", { name: COMPLETED_1 }).click();
  await expect(page.locator(TITLES)).toHaveText(["Write the parity report"]);
});

test("an in-place rename writes the title to Slack", async ({ page }) => {
  await openList(page);
  const [, itemId = ""] = list.itemIds;
  await row(page, "Book the parity run").hover();
  await row(page, "Book the parity run")
    .getByRole("button", { name: "Rename" })
    .click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Book the parity run for Friday");
  await page.keyboard.press("Enter");
  await expect(row(page, "Book the parity run for Friday")).toBeVisible();
  await expect(async () => {
    expect(JSON.stringify(await cellsOf(itemId))).toContain(
      "Book the parity run for Friday"
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

test("completing writes the done column, Undo writes it back", async ({
  page,
}) => {
  await openList(page);
  const [itemId = ""] = list.itemIds;
  await row(page, "Ship the sheet")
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

test("Go to message opens the message and Back to Todo returns to the row", async ({
  page,
}) => {
  await openList(page);
  await row(page, "Ship the sheet")
    .locator('[data-design="todo-message"] button[data-cell]')
    .click();
  await expect(page).toHaveURL(
    new RegExp(
      `conversation=${generalId}.*message=(%22)?${message.ts.replace(".", "\\.")}`
    )
  );
  await expect(page.getByRole("tab", { name: OPEN_2 })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to Todo" }).click();
  await expect(page).toHaveURL(new RegExp(`panel=list(%3A|:)${list.id}`));
  await expect(
    row(page, "Ship the sheet").locator("button[data-cell]").first()
  ).toBeFocused();
});
