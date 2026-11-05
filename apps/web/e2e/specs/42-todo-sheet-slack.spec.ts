import type { SlackListViewWrite } from "@avazal/schema/desktop-slack-list-views";
import { slackViewParams } from "@avazal/slack/list-view-writes";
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
const OPEN_WORK = /Open work/;
const PINNED_TEXT = "The parity run is booked for Friday";
const BOOKED = "Booked the room for Friday";
const REPLY = "Thanks, I'll bring the parity report";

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
        comments: [{ user: SLACK.bob, text: BOOKED }],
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

interface DesktopAsk {
  readonly channel: string;
  readonly input: Readonly<Record<string, unknown>>;
}

const slackApi = async (
  token: string,
  method: string,
  params: Readonly<Record<string, string>>
) =>
  (await (
    await fetch(`${process.env.SLACK_API_URL}/${method}`, {
      method: "POST",
      body: new URLSearchParams({ token, ...params }),
    })
  ).json()) as Readonly<Record<string, unknown>>;

const plainOf = (content: unknown) =>
  JSON.stringify(content)
    .match(/"text":"([^"]*)"/g)
    ?.map((part) => part.slice(8, -1))
    .join("") ?? "";

/* Stands in for the desktop app's bridge: its Slack session is the fake, reached from the test process. */
const desktopThroughFake = async (page: Page, asked: DesktopAsk[]) => {
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  await page.exposeFunction(
    "e2eDesktopCall",
    async (channel: string, input: Readonly<Record<string, unknown>>) => {
      asked.push({ channel, input });
      if (channel === "writeSlackListView") {
        const write = input as unknown as SlackListViewWrite;
        const params = {
          list_id: write.fileId,
          ...slackViewParams(write.columns, write),
        };
        const saved =
          write.target._tag === "Create"
            ? await slackApi(token, "lists.views.create", {
                ...params,
                type: "table",
                name: write.target.name,
              })
            : await slackApi(token, "lists.views.update", {
                ...params,
                id: write.target.viewId,
              });
        const viewId =
          write.target._tag === "Create"
            ? String(saved.id)
            : write.target.viewId;
        return saved.ok === true
          ? { _tag: "Saved", viewId }
          : { _tag: "NotSaved", reason: String(saved.error) };
      }
      if (channel === "readSlackListComments") {
        const fileId = String(input.fileId);
        const read = await slackApi(token, "conversations.replies", {
          channel: `C${fileId.slice(1)}`,
          ts: `${fileId}-${String(input.itemId)}`,
        });
        return read.ok === true
          ? { _tag: "Read", messages: read.messages, more: false }
          : { _tag: "NotRead", reason: String(read.error) };
      }
      const posted = await slackApi(token, "chat.postMessage", {
        channel: String(input.conversationId),
        text: plainOf(input.content),
        ...(input.threadRootId === null
          ? {}
          : { thread_ts: String(input.threadRootId) }),
      });
      return posted.ok === true
        ? { _tag: "Sent", messageId: posted.ts, message: posted.message }
        : { _tag: "NotSent", reason: String(posted.error) };
    }
  );
  await page.addInitScript(() => {
    const scope = window as unknown as Record<string, unknown>;
    const call = scope.e2eDesktopCall as (
      channel: string,
      input: unknown
    ) => Promise<unknown>;
    scope.avazalDesktop = {
      call: (channel: string, input: unknown) => call(channel, input),
      invoke: () => Promise.resolve(),
      on: () => () => undefined,
      read: () => Promise.resolve("e2e"),
    };
  });
};

test("inside the desktop app the pane reads and posts comments through its Slack session", async ({
  page,
}) => {
  const asked: DesktopAsk[] = [];
  await desktopThroughFake(page, asked);
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane.getByText(BOOKED)).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  const [, itemId = ""] = list.itemIds;
  expect(asked[0]).toEqual({
    channel: "readSlackListComments",
    input: expect.objectContaining({ fileId: list.id, itemId }),
  });
  await pane.getByRole("textbox", { name: "Add a comment…" }).fill(REPLY);
  await page.keyboard.press("Enter");
  await expect(pane.getByText(REPLY)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  expect(
    asked.find((entry) => entry.channel === "sendSlackMessage")?.input
  ).toEqual(
    expect.objectContaining({
      conversationId: `C${list.id.slice(1)}`,
      threadRootId: expect.any(String),
    })
  );
  await page.reload();
  await expect(pane.getByText(REPLY)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

interface FakeView {
  readonly filters?: readonly { readonly column_id: string }[];
  readonly id: string;
  readonly name: string;
  readonly sorts?: readonly unknown[];
}

const slackViews = async () => {
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  const info = await slackApi(token, "files.info", { file: list.id });
  const file = info.file as {
    readonly list_metadata: { readonly views: readonly FakeView[] };
  };
  return file.list_metadata.views;
};

const slackView = async (name: string) =>
  (await slackViews()).find((view) => view.name === name);

test("inside the desktop app filters and sorts save into Slack views, both ways", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await desktopThroughFake(page, []);
  await openList(page);
  await page.getByRole("tab", { name: ASSIGNED }).click();
  const chips = page.locator('[data-design="todo-chip"]');
  await expect(chips.first()).toBeVisible();
  const save = page.locator('[data-design="todo-view-save"]');
  if ((await save.count()) === 0) {
    await page
      .getByRole("button", { name: "Remove Due date, soonest first" })
      .click();
  }
  await expect(chips).toHaveText(["Assignee is me"]);
  await save.click();
  await page.getByRole("menuitem", { name: "Update “Assigned to me”" }).click();
  await expect(page.getByText("View saved in Slack")).toBeVisible();
  await expect(save).toHaveCount(0);
  await expect(async () => {
    expect((await slackView("Assigned to me"))?.sorts).toEqual([]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });

  await page.getByRole("button", { name: "Remove Assignee is me" }).click();
  await expect(page.locator(TITLES)).toHaveCount(3);
  await save.click();
  await page.getByRole("textbox", { name: "New view name" }).fill("Open work");
  await page.keyboard.press("Enter");
  await expect(page.getByText("View added in Slack")).toBeVisible();
  const created = page.getByRole("tab", { name: OPEN_WORK });
  await expect(created).toHaveAttribute("aria-selected", "true", {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(save).toHaveCount(0);
  await expect(page.getByRole("tab", { name: ASSIGNED })).toBeVisible();
  const made = await slackView("Open work");
  expect(made?.filters).toEqual([]);

  const token = await slackControl<string>("/token", { user: SLACK.alice });
  await slackApi(token, "lists.views.update", {
    list_id: list.id,
    id: made?.id ?? "",
    sorts: JSON.stringify([{ column_id: "Col3", ascending: false }]),
  });
  await expect(async () => {
    await page.reload();
    await page.getByRole("tab", { name: OPEN_WORK }).click();
    await expect(chips).toHaveText(["Due date, latest first"], {
      timeout: 2000,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(save).toHaveCount(0);
});
