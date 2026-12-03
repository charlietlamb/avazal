import { pullUrl, REPOSITORY } from "@avazal/fixtures/story";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import type { SlackListViewWrite } from "@avazal/schema/desktop/slack/slack-list-requests";
import {
  LIST_RECORD_ARCHIVE,
  listRecordArchiveParams,
} from "@avazal/slack/mapping/lists/list-record-archive";
import { slackViewParams } from "@avazal/slack/mapping/lists/list-view-writes";
import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import { expectNoShift, recordShifts, syntheticClick } from "../layout-shift";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { runNewItemFuzz } from "../todo-sheet/new-item-fuzz";
import { pickDay } from "../todo-sheet/pick-day";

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

interface OpenFrame {
  readonly at: number;
  readonly card: boolean;
  readonly chips: boolean;
  readonly title: boolean;
}

type ListCells = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const ROW = '[data-design="todo-row"]';
const TITLES = `${ROW} [data-design="todo-title"] button[data-cell]`;
const DEVELOPMENT_API =
  /\/v1\/work\/items\/[^/]+\/development(?:\/pull|\?.*)?$/u;
const ATTACH_SEARCH = "Search documents or paste a link";
const FRIDAY = /^Friday/u;
const NEXT_FRIDAY = /^Next Friday/u;
const TOMORROW = /^Tomorrow/u;
const OVERDUE_1 = /Overdue\s*1/u;
const LATER_1 = /Later\s*1/u;
const WORK_DOCUMENTS_API = /\/v1\/work\/items\/[^/]+\/documents/u;
const WORK_DETAIL_PATH = /^\/v1\/work\/items\/[^/]+$/u;
const WORK_DETAIL_API = /\/v1\/work\/items\/[^/?]+\?conversationId=/u;
const HEADERS = '[data-design="todo-columns"] th';
const OPEN_2 = /Open\s*2/;
const OPEN_1 = /Open\s*1/;
const ARCHIVED = /^Archived/;
const ARCHIVED_1 = /Archived\s*1/;
const COMPLETED_1 = /Completed\s*1/;
const ASSIGNED = /Assigned to me/;
const OPEN_WORK = /Open work/;
const MESSAGE_PARAM = /message=/;
const ITEM_PARAM = /item=/;
const SPLIT_CARD = '[data-pane-card]:not([data-pane-card="main"])';
const BIG_TITLE = "Backlog item";
const BIG_PICK = `${BIG_TITLE} 7`;
const PINNED_TEXT = "The parity run is booked for Friday";
const BOOKED = "Booked the room for Friday";
const REPLY = "Thanks, I'll bring the parity report";
const SLACK_COMMENT_LINK_OUT = /Comments are in Slack|Open in Slack/;
const SHEET_COMMENT = /^Sheet comment \d+$/;
const GITHUB_CONTROL = process.env.E2E_GITHUB_CONTROL_URL;
const ORDERING = /^Ordering, /;

const openDisplay = (page: Page) =>
  page.getByRole("button", { name: "Display", exact: true }).click();

const clearSort = async (page: Page) => {
  await openDisplay(page);
  await page.getByRole("button", { name: ORDERING }).click();
  await page.getByRole("menuitemcheckbox", { name: "Manual" }).click();
  await page.keyboard.press("Escape");
};

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };
let launch: SeededList = { id: "", itemIds: [] };
let assets: SeededList = { id: "", itemIds: [] };
let notes: SeededList = { id: "", itemIds: [] };
let message: Posted = { channel: "", ts: "" };

const permalink = (posted: Posted) =>
  `https://fake.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`;

const TODO_SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
  { id: "Col3", name: "Due date", type: "todo_due_date" },
  { id: "Col4", name: "Message", type: "message" },
];

const seedList = (posted: Posted) =>
  slackControl<SeededList>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: TODO_SCHEMA,
    items: [
      {
        fields: {
          Col0: { text: "Ship the sheet" },
          Col1: { checkbox: false },
          Col2: { user: [SLACK.alice] },
          Col3: { date: ["2026-11-20"] },
          Col4: { message: [{ value: permalink(posted) }] },
        },
        comments: Array.from({ length: 16 }, (_, index) => ({
          user: SLACK.bob,
          text: `Sheet comment ${index + 1}`,
        })),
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

const cellsOf = (itemId: string, listId = list.id) =>
  slackControl<ListCells | null>(`/list-item?list=${listId}&item=${itemId}`);

const openList = async (page: Page, listId = list.id) => {
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${listId}`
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
  await slackControl("/channels", { count: 32 });
  launch = await slackControl<SeededList>("/list", {
    title: "Launch",
    user: SLACK.bob,
    schema: [
      ...TODO_SCHEMA,
      { id: "Col5", name: "Context", type: "rich_text" },
    ],
    items: [{ fields: { Col0: { text: "Plan the launch" } } }],
  });
  await slackControl("/tab", {
    channel: SLACK.general,
    type: "list",
    fileId: launch.id,
    label: "Launch",
  });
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
  assets = await slackControl<SeededList>("/list", {
    title: "Assets",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Context", type: "rich_text" },
      { id: "Col2", name: "Files", type: "attachment" },
    ],
    items: [{ fields: { Col0: { text: "Brief the press" } } }],
  });
  notes = await slackControl<SeededList>("/list", {
    title: "Notes",
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Context", type: "rich_text" },
    ],
    items: [{ fields: { Col0: { text: "Review the mockup" } } }],
  });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an item's title and chips paint from the list without waiting on the network", async ({
  page,
}, info) => {
  const big = await slackControl<SeededList>("/list", {
    title: "Backlog",
    user: SLACK.bob,
    schema: TODO_SCHEMA,
    items: Array.from({ length: 60 }, (_, index) => ({
      fields: {
        Col0: { text: `${BIG_TITLE} ${index + 1}` },
        Col1: { checkbox: index % 4 === 0 },
        Col2: { user: [index % 2 === 0 ? SLACK.alice : SLACK.bob] },
        Col3: { date: ["2026-11-20"] },
        Col4: { message: [{ value: permalink(message) }] },
      },
    })),
  });
  await openList(page, big.id);
  await page.route("**/v1/work/items/**", () => undefined);
  await page.route("**/items/*/comments**", () => undefined);
  await page.evaluate(() => {
    const frames: OpenFrame[] = [];
    const card = '[data-pane-card]:not([data-pane-card="main"])';
    let clicked = 0;
    document.addEventListener(
      "pointerdown",
      () => {
        clicked = performance.now();
      },
      { capture: true, once: true }
    );
    const watch = () => {
      if (clicked > 0) {
        frames.push({
          at: performance.now() - clicked,
          card: document.querySelector(card) !== null,
          chips:
            document.querySelector(
              `${card} [data-design="todo-pane-chips"]`
            ) !== null,
          title:
            document.querySelector(
              `${card} [data-design="todo-pane-title"]`
            ) !== null,
        });
      }
      if (frames.length < 120) {
        requestAnimationFrame(watch);
      }
    };
    requestAnimationFrame(watch);
    Object.assign(window, { openFrames: frames });
  });
  await row(page, BIG_PICK)
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page
    .locator('[data-pane-card]:not([data-pane-card="main"])')
    .getByRole("complementary", { name: "Item details" });
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    BIG_PICK,
    { timeout: 1000 }
  );
  await expect(pane.locator('[data-design="todo-pane-chips"]')).toBeVisible({
    timeout: 1000,
  });
  const frames = await page.evaluate(
    () => (window as unknown as { openFrames: OpenFrame[] }).openFrames
  );
  const painted = frames.find((frame) => frame.card);
  console.log(`item painted ${Math.round(painted?.at ?? -1)}ms after click`);
  expect(painted?.title, "the card's first frame holds the item").toBe(true);
  expect(painted?.chips, "the card's first frame holds its chips").toBe(true);
  if (process.env.E2E_WEB_MODE === "production") {
    expect(painted?.at ?? Number.POSITIVE_INFINITY).toBeLessThan(50);
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({
      path: info.outputPath(`item-opened-${colorScheme}.png`),
    });
  }
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

for (const origin of ["list row", "split detail"] as const) {
  test(`Delete issue from the ${origin} persists and closes the matching split pane`, async ({
    page,
  }, info) => {
    const seeded = await seedList(message);
    const [itemId = "", survivorId = ""] = seeded.itemIds;
    const path = `/v1/chat/conversations/${generalId}/lists/${seeded.id}/items/${itemId}`;
    const main = page.locator('[data-pane-card="main"]');
    const target = main.locator(`${ROW}[data-row="${itemId}"]`);
    const survivor = main.locator(
      `[data-design="todo-title"] button[data-cell="${survivorId}:Col0"]`
    );
    const split = page.locator('[data-pane-card]:not([data-pane-card="main"])');
    const pane = split.getByRole("complementary", { name: "Item details" });
    const dialog = page.getByRole("dialog", {
      name: "Delete issue?",
      exact: true,
    });
    let deletes = 0;
    page.on("request", (request) => {
      if (
        request.method() === "DELETE" &&
        new URL(request.url()).pathname === path
      ) {
        deletes += 1;
      }
    });
    await openList(page, seeded.id);
    await target
      .locator('[data-design="todo-title"] button[data-cell]')
      .click();
    await expect(pane).toBeVisible();
    await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
      "Ship the sheet"
    );
    const trigger = (origin === "list row" ? target : pane).getByRole(
      "button",
      {
        name: "Item actions",
      }
    );
    await target.hover();
    await trigger.click();
    await page.getByRole("menuitem", { name: "Delete issue…" }).click();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        localStorage.setItem("theme", value);
        document.documentElement.classList.toggle("dark", value === "dark");
        document.documentElement.style.colorScheme = value;
      }, theme);
      const screenshot = info.outputPath(
        `delete-${origin.replace(" ", "-")}-${theme}.png`
      );
      await page.screenshot({ animations: "disabled", path: screenshot });
      await info.attach(`delete-${theme}`, {
        path: screenshot,
        contentType: "image/png",
      });
    }
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(pane).toBeVisible();
    expect(deletes).toBe(0);
    expect(await cellsOf(itemId, seeded.id)).not.toBeNull();
    await target.hover();
    await trigger.click();
    await page.getByRole("menuitem", { name: "Delete issue…" }).click();
    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" &&
        new URL(response.url()).pathname === path
    );
    await dialog
      .getByRole("button", { name: "Delete issue", exact: true })
      .click();
    expect((await deleted).ok()).toBe(true);
    await expect(dialog).toHaveCount(0);
    await expect(target).toHaveCount(0);
    await expect(split).toHaveCount(0);
    await expect(survivor).toBeFocused();
    expect(deletes).toBe(1);
    await expect.poll(() => cellsOf(itemId, seeded.id)).toBeNull();
    await page.reload();
    await expect(survivor).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(target).toHaveCount(0);
    await expect(split).toHaveCount(0);
  });
}

test("scrolling rows past a resting pointer reads no comments until it settles on one", async ({
  page,
}) => {
  const long = await slackControl<SeededList>("/list", {
    title: "Long backlog",
    user: SLACK.bob,
    schema: TODO_SCHEMA,
    items: Array.from({ length: 120 }, (_, index) => ({
      fields: { Col0: { text: `Long item ${index + 1}` } },
      ...(index % 10 === 0
        ? { comments: [{ user: SLACK.bob, text: `Note ${index + 1}` }] }
        : {}),
    })),
  });
  await openList(page, long.id);
  const reads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/comments")) {
      reads.push(request.url());
    }
  });
  const box = await page.locator(TITLES).nth(3).boundingBox();
  await page.mouse.move((box?.x ?? 0) + 40, (box?.y ?? 0) + 10);
  await page.waitForTimeout(50);
  for (let step = 0; step < 20; step += 1) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(600);
  expect(reads.length, "only the row the pointer rests on").toBeLessThanOrEqual(
    1
  );
  const first = long.itemIds[0] ?? "";
  await page.mouse.wheel(0, -10_000);
  await row(page, "Long item 1")
    .first()
    .locator('[data-design="todo-title"] button[data-cell]')
    .hover();
  await expect
    .poll(() => reads.filter((url) => url.includes(first)).length)
    .toBe(1);
});

test("an item opens in its own split pane beside the table, steps and closes", async ({
  page,
}) => {
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const card = page.locator('[data-pane-card]:not([data-pane-card="main"])');
  const pane = card.getByRole("complementary", { name: "Item details" });
  await expect(pane).toBeVisible();
  await expect(
    page.locator('[data-pane-card="main"]').locator(TITLES).first()
  ).toBeVisible();
  await expect(page).not.toHaveURL(ITEM_PARAM);
  const header = pane.locator('[data-design="todo-pane-header"]');
  await expect(header).toContainText("Todo");
  await expect(header).toContainText("in");
  await expect(header).toContainText("2 of 2");
  await expect(
    row(page, "Book the parity run").locator(
      '[data-design="todo-title"] button[data-cell]'
    )
  ).toBeFocused();
  for (const [key, at] of [
    ["k", "1 of 2"],
    ["j", "2 of 2"],
  ] as const) {
    await page.keyboard.press(key);
    await page.keyboard.press("Enter");
    await expect(header).toContainText(at);
  }
  await expect(card).toHaveCount(1);
  await header.getByRole("button", { name: "Previous item" }).click();
  await expect(header).toContainText("1 of 2");
  await expect(card).toHaveCount(1);
  await header.getByRole("button", { name: "Close pane" }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator(TITLES).first()).toBeVisible();
});

test("arrow keys enter the list from anywhere and the open item follows them", async ({
  page,
}, info) => {
  await openList(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(TITLES).first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(TITLES).nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  const card = page.locator('[data-pane-card]:not([data-pane-card="main"])');
  const header = card.locator('[data-design="todo-pane-header"]');
  await expect(header).toContainText("2 of 2");
  await page.keyboard.press("ArrowUp");
  await expect(header).toContainText("1 of 2");
  await expect(page.locator(TITLES).first()).toBeFocused();
  await expect(card).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("pane-follows-arrows.png") });
  await header.getByRole("button", { name: "Next item" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(header).toContainText("2 of 2");
  await header.getByRole("button", { name: "Previous item" }).focus();
  await page.keyboard.press("ArrowUp");
  await expect(header).toContainText("1 of 2");
  await expect(card).toHaveCount(1);
  await header.getByRole("button", { name: "Close pane" }).click();
  await expect(card).toHaveCount(0);
});

test("archiving an item hides it from Open, keeps it after a reload and restores from the Archived tab", async ({
  page,
}, info) => {
  const title = "Book the parity run";
  await openList(page);
  const target = row(page, title);
  await target.hover();
  await target.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await expect(target).toHaveCount(0);
  await expect(page.getByRole("tab", { name: OPEN_1 })).toBeVisible();
  await page.screenshot({ path: info.outputPath("archived-toast.png") });
  await page.reload();
  await expect(page.locator(TITLES).first()).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(target).toHaveCount(0);
  await page.getByRole("tab", { name: ARCHIVED_1 }).click();
  await expect(target).toBeVisible();
  await page.screenshot({ path: info.outputPath("archived-tab.png") });
  await target.locator('[data-design="todo-title"] button[data-cell]').focus();
  await page.keyboard.press("a");
  await expect(page.getByText("Restored", { exact: true })).toBeVisible();
  await expect(page.getByRole("tab", { name: ARCHIVED })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: OPEN_2 })).toBeVisible();
  await page.reload();
  await expect(row(page, title)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

test("links a library document to a Slack todo and shows an authorized backlink", async ({
  page,
}) => {
  const name = "Parity run preparation";
  const created = await page.request.post("/v1/documents", {
    data: { kind: "file", name, parentId: null, markdown: "Preparation notes" },
  });
  expect(created.ok()).toBe(true);
  const document: { readonly id: string } = await created.json();
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const documents = pane.getByRole("region", { name: "Documents" });
  await documents.getByRole("button", { name: "Link document" }).click();
  await page
    .getByRole("textbox", { name: "Search documents or paste a link" })
    .fill(name);
  await page.getByRole("menuitem", { name }).click();
  const linked = documents.getByRole("link", { name });
  await expect(linked).toBeVisible();
  await linked.click();
  await expect(page).toHaveURL(new RegExp(`/files\\?document=${document.id}`));
  const related = page
    .getByRole("region", { name: "Related todos" })
    .getByRole("link", { name: "Book the parity run" });
  await expect(related).toBeVisible();
  await related.click();
  const split = page.locator(SPLIT_CARD);
  await expect(
    split
      .getByRole("complementary", { name: "Item details" })
      .locator('[data-design="todo-pane-title"]')
  ).toContainText("Book the parity run");
  await expect(page).toHaveURL(new RegExp(`/files\\?document=${document.id}`));
  await split.getByRole("button", { name: "Close pane" }).click();
  await expect(split).toHaveCount(0);
  await page
    .locator(`[data-tab-link][href*="conversation=${generalId}"]`)
    .first()
    .click();
  await expect(linked).toBeVisible();
  await documents
    .getByRole("button", { name: `Remove link to ${name}` })
    .click();
  await expect(linked).toHaveCount(0);
  expect((await page.request.get(`/v1/documents/${document.id}`)).ok()).toBe(
    true
  );
});

test("a document backlink uses another authorized channel for the same Slack list", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await slackControl("/join", { channel: SLACK.random, user: SLACK.alice });
  await slackControl("/share", {
    channel: SLACK.general,
    user: SLACK.bob,
    fileId: list.id,
  });
  await slackControl("/share", {
    channel: SLACK.random,
    user: SLACK.bob,
    fileId: list.id,
  });
  let originalId = "";
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    expect(response.ok()).toBe(true);
    const sidebar: SidebarPage = await response.json();
    originalId =
      sidebar.rows.find(
        (entry) => entry.conversation.externalId === SLACK.random
      )?.conversation.id ?? "";
    expect(originalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const sourceUrl = `/v1/chat/conversations/${originalId}/lists/${list.id}`;
  let data: {
    readonly tasks: readonly { readonly work: { readonly id: string } }[];
  } = { tasks: [] };
  await expect(async () => {
    const source = await page.request.get(sourceUrl);
    expect(source.ok()).toBe(true);
    data = await source.json();
  }).toPass({ intervals: [15_000], timeout: SYNC_TIMEOUT_MS });
  const task = data.tasks[0];
  expect(task).toBeDefined();
  if (!task) {
    return;
  }
  const created = await page.request.post("/v1/documents", {
    data: { kind: "file", name: "Shared list notes", parentId: null },
  });
  expect(created.ok()).toBe(true);
  const document: { readonly id: string } = await created.json();
  const linked = await page.request.post(
    `/v1/work/items/${task.work.id}/documents`,
    {
      data: { conversationId: originalId, documentId: document.id },
    }
  );
  expect(linked.ok()).toBe(true);
  const left = await page.request.post(
    `/v1/chat/conversations/${originalId}/leave`
  );
  expect(left.ok()).toBe(true);
  await expect(async () => {
    expect((await page.request.get(sourceUrl)).ok()).toBe(false);
    const backlinks = await page.request.get(
      `/v1/documents/${document.id}/work-items`
    );
    expect(backlinks.ok()).toBe(true);
    expect(await backlinks.json()).toMatchObject([
      { id: task.work.id, conversationId: generalId, listId: list.id },
    ]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

test("the merge preference survives reloading a Slack todo without changing its completion", async ({
  page,
}) => {
  await openList(page);
  const detailResponse = page.waitForResponse(WORK_DETAIL_API);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const rule = pane.getByRole("switch", { name: "Auto-complete on merge" });
  const detail = await detailResponse;
  const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  expect(detail.status()).toBe(200);
  expect(await detail.json()).toMatchObject({
    task: { id: list.itemIds[1] },
    source: { ref: { conversationId: generalId, fileId: list.id } },
    automation: { enabled: false },
    completion: { completed: false },
    development: null,
    documents: [],
  });
  await expect(rule).not.toBeChecked();
  if (screenshots) {
    await expect(pane.getByText(BOOKED)).toBeVisible();
    await pane.screenshot({ path: `${screenshots}/avazal-merge-rule-off.png` });
  }
  await rule.click();
  await expect(rule).toHaveAttribute("aria-busy", "false");
  await expect(rule).toBeChecked();
  await page.reload();
  await expect(rule).toBeChecked({ timeout: SYNC_TIMEOUT_MS });
  await expect(pane.getByText("Waiting for a linked branch.")).toBeVisible();
  if (screenshots) {
    await expect(pane.getByText(BOOKED)).toBeVisible();
    await expect(
      pane
        .locator('[data-design="todo-pane-title"]')
        .getByRole("button", { name: "Mark done" })
    ).toBeEnabled();
    await pane.screenshot({
      path: `${screenshots}/avazal-merge-rule-waiting.png`,
    });
  }
  await expect(row(page, "Book the parity run")).not.toHaveAttribute(
    "data-done"
  );
  await rule.click();
  await expect(rule).toHaveAttribute("aria-busy", "false");
  await expect(rule).not.toBeChecked();
});

test("completion reconciles without duplicate list or view reads", async ({
  page,
}, info) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await expect(async () => {
    const response = await page.request.get("/v1/chat/workspaces");
    expect(response.ok()).toBe(true);
    const connections: readonly WorkspaceConnection[] = await response.json();
    const progress = connections.find(
      ({ workspace }) => workspace.id === workspaceId
    )?.sync;
    expect(progress?.conversations).toBeGreaterThan(0);
    expect(progress?.complete).toBe(progress?.conversations);
    await info.attach("workspace-import-before-open", {
      body: JSON.stringify(progress),
      contentType: "application/json",
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await openList(page);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "GET" &&
      new URL(request.url()).pathname.startsWith("/v1/")
    ) {
      requests.push(new URL(request.url()).pathname);
    }
  });
  const todo = row(page, "Ship the sheet");
  await todo.locator('[data-design="todo-title"] button[data-cell]').click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const complete = pane
    .locator('[data-design="todo-pane-title"]')
    .getByRole("button", { name: "Mark done" });
  await expect(complete).toBeEnabled();
  await expect(
    pane.getByRole("switch", { name: "Auto-complete on merge" })
  ).toBeEnabled();
  const opened = [...requests];
  requests.length = 0;
  await complete.click();
  await expect(pane.getByText("Completed", { exact: true })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await page.waitForTimeout(2000);
  const counts = {
    opened,
    completion: requests,
    lists: requests.filter((path) => path.endsWith(`/lists/${list.id}`)).length,
    views: requests.filter((path) => path.endsWith(`/lists/${list.id}/view`))
      .length,
    details: requests.filter((path) => WORK_DETAIL_PATH.test(path)).length,
  };
  console.log("TODO READ COUNTS", JSON.stringify(counts));
  await info.attach("todo-read-counts", {
    body: JSON.stringify(counts),
    contentType: "application/json",
  });
  expect(counts.lists).toBeGreaterThanOrEqual(1);
  expect(counts.lists).toBeLessThanOrEqual(2);
  expect(counts.views).toBe(0);
  expect(counts.details).toBeLessThanOrEqual(2);
  expect(
    opened.filter((path) => path === "/v1/chat/sidebar").length
  ).toBeLessThanOrEqual(1);
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    await page.screenshot({
      path: info.outputPath(`completion-${theme}.png`),
      animations: "disabled",
    });
  }
  await pane.getByRole("button", { name: "Undo" }).click();
  await expect(complete).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  expect((await cellsOf(list.itemIds[0] ?? ""))?.Col1?.checkbox).toBe(false);
});

test("completes a Slack todo and undoes it after read-back", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  await openList(page);
  const todo = row(page, "Ship the sheet");
  await todo.locator('[data-design="todo-title"] button[data-cell]').click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const complete = pane
    .locator('[data-design="todo-pane-title"]')
    .getByRole("button", { name: "Mark done" });
  await expect(complete).toBeEnabled();
  const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  await slackControl("/latency", { apiMs: 350, fileMs: 0 });
  try {
    await complete.click();
    await expect(pane.getByText("Completion pending")).toBeVisible();
    await expect(
      pane.getByText("Syncing completion with the todo list.")
    ).toBeVisible();
    if (screenshots) {
      await pane.screenshot({
        path: `${screenshots}/avazal-completion-pending.png`,
      });
    }
    const undo = pane.getByRole("button", { name: "Undo" });
    await expect(undo).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(pane.getByText("Completed", { exact: true })).toBeVisible();
    expect((await cellsOf(list.itemIds[0] ?? ""))?.Col1?.checkbox).toBe(true);
    if (screenshots) {
      await pane.screenshot({
        path: `${screenshots}/avazal-completion-completed.png`,
      });
    }
    await undo.click();
    await expect(pane.getByText("Reopening pending")).toBeVisible();
    if (screenshots) {
      await pane.screenshot({
        path: `${screenshots}/avazal-completion-undo.png`,
      });
    }
    await expect(complete).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
    expect((await cellsOf(list.itemIds[0] ?? ""))?.Col1?.checkbox).toBe(false);
  } finally {
    await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  }
  await slackControl("/fail-next-update", {});
  await complete.click();
  await expect(
    pane.getByText("Needs attention", { exact: true })
  ).toBeVisible();
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-completion-needs-attention.png`,
    });
  }
  expect((await cellsOf(list.itemIds[0] ?? ""))?.Col1?.checkbox).toBe(false);
  await pane.getByRole("button", { name: "Check access and retry" }).click();
  await expect(pane.getByText("Completed", { exact: true })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await pane.getByRole("button", { name: "Undo" }).click();
  await expect(complete).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  expect((await cellsOf(list.itemIds[0] ?? ""))?.Col1?.checkbox).toBe(false);
});

test("links verified development, explicitly chooses a PR, and shows the compact chip", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const url = "https://github.com/acme/app/tree/dev";
  const pull = (number: number) => ({
    id: String(number),
    number,
    url: `https://github.com/acme/app/pull/${number}`,
    base: "main",
    head: "dev",
    headRepositoryId: "77",
    headSha: "head",
    state: "open",
    mergedAt: null,
    mergeSha: null,
  });
  interface Development {
    branch: string;
    branchesDeleted: boolean;
    kind: string;
    pulls: ReturnType<typeof pull>[];
    repository: string;
    selectedPullId: string | null;
    url: string;
    version: number;
  }
  let projection: Development | null = null;
  let accessUnavailable = false;
  let firstPullClosed = false;
  await page.route("**/v1/work/connections/github", (route) =>
    route.fulfill({ json: { configured: true, installations: 1 } })
  );
  await page.route("**/v1/work/connections/github/candidates", (route) =>
    route.fulfill({ json: [] })
  );
  await page.route(WORK_DETAIL_API, async (route) => {
    const response = await route.fetch();
    const item = await response.json();
    const visible =
      firstPullClosed && projection
        ? { ...projection, pulls: [pull(8)] }
        : projection;
    await route.fulfill({
      response,
      json: {
        ...item,
        development:
          accessUnavailable && visible
            ? { kind: "unavailable", version: visible.version }
            : visible,
      },
    });
  });
  await page.route(DEVELOPMENT_API, async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      const body = request.postDataJSON();
      if (projection && request.url().endsWith("/pull")) {
        expect(body).toMatchObject({ expectedVersion: 1, pullId: "8" });
        projection = {
          ...projection,
          version: 2,
          selectedPullId: body.pullId,
        };
      } else {
        expect(body).toMatchObject({ expectedVersion: null, url });
        projection = {
          kind: "branch",
          url,
          repository: "acme/app",
          branch: "dev",
          branchesDeleted: false,
          pulls: [pull(7), pull(8)],
          selectedPullId: null,
          version: 1,
        };
      }
    }
    if (request.method() === "DELETE") {
      projection = null;
      await route.fulfill({ status: 204 });
      return;
    }
    await route.fulfill({ json: projection });
  });
  await page.route(
    `**/v1/chat/conversations/${generalId}/lists/${list.id}`,
    async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      if (projection?.selectedPullId) {
        for (const task of data.tasks) {
          if (task.id === list.itemIds[1] && task.work) {
            task.work.development = {
              kind: "pull",
              label: `#${projection.selectedPullId}`,
              state: "open",
            };
          }
        }
      }
      await route.fulfill({ response, json: data });
    }
  );
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const rule = pane.getByRole("switch", { name: "Auto-complete on merge" });
  await rule.click();
  await expect(rule).toHaveAttribute("aria-busy", "false");
  await pane.getByRole("button", { name: "Link branch or PR" }).click();
  await page
    .getByRole("textbox", { name: "Search or paste a GitHub link" })
    .fill(url);
  await page.getByRole("menuitem", { name: "Link dev" }).click();
  await expect(pane.getByText("Choose a pull request to watch.")).toBeVisible();
  const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-merge-rule-choose-pr.jpeg`,
    });
  }
  await expect(
    pane.getByRole("button", { name: "Watch #7 into main" })
  ).toBeVisible();
  firstPullClosed = true;
  await expect(
    pane.getByRole("button", { name: "Watch #7 into main" })
  ).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(
    pane.getByRole("button", { name: "Watch #8 into main" })
  ).toBeVisible();
  await pane.getByRole("button", { name: "Watch #8 into main" }).click();
  await expect(pane.getByText("When #8 merges into main.")).toBeVisible();
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-merge-rule-watching-pr.jpeg`,
    });
  }
  await expect(
    row(page, "Book the parity run").locator('[data-design="todo-development"]')
  ).toContainText("#8");
  accessUnavailable = true;
  await expect(
    pane.getByText("Watching paused. Check GitHub access.")
  ).toBeVisible({ timeout: 20_000 });
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-merge-rule-access-paused.jpeg`,
    });
  }
  await expect(
    pane.getByRole("link", { name: "dev", exact: true })
  ).toHaveCount(0);
  accessUnavailable = false;
  await expect(pane.getByText("When #8 merges into main.")).toBeVisible({
    timeout: 20_000,
  });
  await pane.getByRole("button", { name: "Unlink" }).click();
  await expect(pane.getByText("Waiting for a linked branch.")).toBeVisible();
  await rule.click();
  await expect(rule).not.toBeChecked();
  await expect(rule).toHaveAttribute("aria-busy", "false");
  await page.unrouteAll({ behavior: "wait" });
});

test("a signed GitHub merge completes the linked Slack todo and Undo reopens it", async ({
  page,
}) => {
  test.skip(GITHUB_CONTROL === undefined, "needs the hermetic GitHub fake");
  test.setTimeout(120_000);
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const rule = pane.getByRole("switch", { name: "Auto-complete on merge" });
  await rule.click();
  await expect(rule).toBeChecked();
  await pane.getByRole("button", { name: "Link branch or PR" }).click();
  await page
    .getByRole("textbox", { name: "Search or paste a GitHub link" })
    .fill(`${REPOSITORY.url}/tree/dev`);
  await page.getByRole("menuitem", { name: "Link dev" }).click();
  await expect(pane.getByText("Waiting for a pull request.")).toBeVisible();
  expect((await page.request.post(`${GITHUB_CONTROL}/control/open`)).ok()).toBe(
    true
  );
  await expect(pane.getByText("When #7 merges into main.")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(
    pane.getByRole("link", { name: "#7", exact: true })
  ).toHaveAttribute("href", pullUrl(7));
  expect(
    (await page.request.post(`${GITHUB_CONTROL}/control/merge`)).ok()
  ).toBe(true);
  const undo = pane.getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expect(pane.getByText("Completed after #7 merged.")).toBeVisible();
  await expect(pane.getByText("#7 merged into main.")).toBeVisible();
  const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-completion-merged-pr.png`,
    });
  }
  const itemId = list.itemIds[1] ?? "";
  expect((await cellsOf(itemId))?.Col1?.checkbox).toBe(true);
  await undo.click();
  await expect(
    pane
      .locator('[data-design="todo-pane-title"]')
      .getByRole("button", { name: "Mark done" })
  ).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  expect((await cellsOf(itemId))?.Col1?.checkbox).toBe(false);
  await pane.getByRole("button", { name: "Unlink" }).click();
  await expect(
    pane.getByRole("button", { name: "Link branch or PR" })
  ).toBeVisible();
});

for (const theme of ["light", "dark"]) {
  test(`forward comments preserve pages, cooldown and retry in ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await openList(page);
    await page.clock.install();
    let requests = 0;
    let fail = true;
    let remaining: unknown[] = [];
    let expectedCount = 0;
    await page.route("**/items/*/comments?*", async (route) => {
      requests += 1;
      expect(new URL(route.request().url()).searchParams.get("cursor")).toBe(
        "comments:test-forward"
      );
      if (fail) {
        await route.fulfill({ status: 500 });
        return;
      }
      await route.fulfill({
        json: {
          messages: remaining,
          members: [],
          hasMore: false,
          nextCursor: null,
        },
      });
    });
    await page.route("**/items/*/comments", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const messages = [...body.messages].sort(
        (a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt)
      );
      expectedCount = messages.length;
      expect(expectedCount).toBeGreaterThan(2);
      remaining = messages.slice(2);
      await route.fulfill({
        json: {
          ...body,
          messages: messages.slice(0, 2),
          hasMore: true,
          nextCursor: "comments:test-forward",
          continuation: {
            direction: "newer",
            availableAt: new Date(Date.now() + 60_000).toISOString(),
          },
        },
      });
    });
    await row(page, "Ship the sheet")
      .locator('[data-design="todo-title"] button[data-cell]')
      .click();
    const pane = page.getByRole("complementary", { name: "Item details" });
    const comments = pane.getByText(SHEET_COMMENT);
    const more = pane.getByRole("button", { name: "Load newer" });
    await expect(comments).toHaveCount(2);
    await expect(more).toBeDisabled();
    await expect(
      pane.getByText("Showing earlier comments. Load newer to see the rest.")
    ).toBeVisible();
    await expect(pane.getByRole("button", { name: "Load older" })).toHaveCount(
      0
    );
    expect(requests).toBe(0);
    await pane.screenshot({
      path: info.outputPath(`comments-forward-${theme}.png`),
    });
    await page.clock.fastForward(61_000);
    await expect(more).toBeEnabled();
    await more.click();
    await expect(pane.getByText("Could not load more comments.")).toBeVisible();
    await expect(comments).toHaveCount(2);
    expect(requests).toBe(1);
    fail = false;
    await more.click();
    await expect(comments).toHaveCount(expectedCount);
    await expect(more).toHaveCount(0);
    await expect(pane.getByText("Could not load more comments.")).toHaveCount(
      0
    );
    expect(requests).toBe(2);
    await pane.screenshot({
      path: info.outputPath(`comments-complete-${theme}.png`),
    });
  });
}

test("the browser pane shows the source and pages and posts Slack comments", async ({
  page,
}) => {
  const commentsUrl = "**/items/*/comments";
  await page.route(commentsUrl, (route) => route.fulfill({ status: 500 }));
  await openList(page);
  await row(page, "Ship the sheet")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane.getByText(PINNED_TEXT)).toBeVisible();
  await expect(pane.getByText("Couldn’t load comments.")).toBeVisible();
  await page.unroute(commentsUrl);
  await pane.getByRole("button", { name: "Retry", exact: true }).click();
  const card = pane
    .locator('[data-design="todo-pane-fields"]')
    .locator('[data-design="todo-message-card"]');
  await expect(card).toContainText("general");
  await expect(
    card.getByRole("button", { name: "Go to message" })
  ).toBeVisible();
  await expect(
    pane.getByText("Sheet comment 16", { exact: true })
  ).toBeVisible();
  await expect(pane.getByText("Sheet comment 1", { exact: true })).toHaveCount(
    0
  );
  await expect(pane.getByText(SLACK_COMMENT_LINK_OUT)).toHaveCount(0);
  const more = pane
    .getByRole("region", { name: "Activity" })
    .getByRole("button", { name: "Load older" });
  await expect(more).toBeVisible();
  const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-todo-comments-source.png`,
    });
  }
  await more.click();
  await expect(
    pane.getByText("Sheet comment 1", { exact: true })
  ).toBeVisible();
  await expect(more).toHaveCount(0);
  await expect(pane.getByText(SHEET_COMMENT)).toHaveText(
    Array.from({ length: 16 }, (_, index) => `Sheet comment ${index + 1}`)
  );
  if (screenshots) {
    await pane.screenshot({
      path: `${screenshots}/avazal-todo-comments-page.png`,
    });
  }
  const composer = pane.getByRole("textbox", { name: "Add a comment…" });
  await expect(
    pane.locator('[data-design="todo-pane-body"]').getByRole("textbox")
  ).toHaveCount(0);
  await page.route(commentsUrl, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 429,
          json: {
            _tag: "RateLimited",
            message: "Slack is rate limiting requests",
            retryAfterSeconds: 1,
          },
        })
      : route.fallback()
  );
  await composer.fill(REPLY);
  await composer.press("Enter");
  await expect(page.getByText("Comment not posted")).toBeVisible();
  await expect(composer).toHaveText(REPLY);
  await expect(
    pane
      .locator('[data-design="todo-comments"]')
      .getByText(REPLY, { exact: true })
  ).toHaveCount(0);
  await page.unroute(commentsUrl);
  const posted = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/comments")
  );
  await page.keyboard.press("Enter");
  const retry = await posted;
  expect(retry.ok()).toBe(true);
  expect(retry.request().postDataJSON()).toMatchObject({ retry: false });
  await expect(composer).toHaveText("");
  await expect(pane.getByText(REPLY)).toBeVisible();
});

test("a failed background comment refresh retains comments and recovers only after manual retry", async ({
  page,
}, info) => {
  await openList(page);
  await row(page, "Book the parity run")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const comment = pane.getByText(BOOKED, { exact: true });
  const error = pane.getByText("Couldn’t refresh comments.");
  const retry = pane.getByRole("button", { name: "Retry", exact: true });
  await expect(comment).toBeVisible();
  const commentsUrl = "**/items/*/comments**";
  let refreshes = 0;
  let failing = true;
  await page.route(commentsUrl, (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    refreshes += 1;
    return failing ? route.fulfill({ status: 500 }) : route.fallback();
  });
  await page.clock.setSystemTime(new Date(Date.now() + 30_000));
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(error).toBeVisible();
  await expect(comment).toBeVisible();
  await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  expect(refreshes).toBe(1);
  await info.attach("comments-background-refresh-failed", {
    body: await pane.screenshot({
      path: info.outputPath("comments-background-refresh-failed.png"),
    }),
    contentType: "image/png",
  });
  await retry.click();
  await expect.poll(() => refreshes).toBe(2);
  await expect(error).toBeVisible();
  await expect(comment).toBeVisible();
  await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  failing = false;
  await retry.click();
  await expect.poll(() => refreshes).toBe(3);
  await expect(error).toHaveCount(0);
  await expect(retry).toHaveCount(0);
  await expect(comment).toBeVisible();
  await expect(comment).toHaveCount(1);
  await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  await info.attach("comments-background-refresh-recovered", {
    body: await pane.screenshot({
      path: info.outputPath("comments-background-refresh-recovered.png"),
    }),
    contentType: "image/png",
  });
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
  await clearSort(page);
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

test("F filters through three-part chips and ⇧D shows or hides properties", async ({
  page,
}) => {
  await openList(page);
  await page.locator(TITLES).first().focus();
  await page.keyboard.press("f");
  const search = page.getByRole("textbox", { name: "Filter…" });
  await expect(search).toBeFocused();
  await page.keyboard.type("zzz");
  await expect(page.getByText("No matching fields or values")).toBeVisible();
  await search.fill("due");
  await expect(
    page.locator('[data-design="todo-filter-menu"] [role^="menuitem"]')
  ).toHaveText(["Due date"]);
  await search.fill("");
  await page.getByRole("menuitem", { name: "Due date" }).click();
  await page.getByRole("menuitem", { name: "is empty" }).click();
  await expect(
    page.getByRole("group", { name: "Due date is empty" })
  ).toBeVisible();
  await expect(page.locator(TITLES)).toHaveText(["Book the parity run"]);

  await page
    .getByRole("button", { name: "Due date operator, is empty" })
    .click();
  await page.getByRole("menuitemcheckbox", { name: "is not empty" }).click();
  await expect(page.locator(TITLES)).toHaveText(["Ship the sheet"]);
  await page
    .getByRole("button", { name: "Remove Due date is not empty" })
    .click();
  await expect(page.locator('[data-design="todo-chip"]')).toHaveCount(0);
  await expect(page.locator(TITLES)).toHaveCount(2);

  await page.keyboard.press("Shift+D");
  const message = page.getByRole("button", { name: "Message", exact: true });
  await expect(message).toHaveAttribute("aria-pressed", "true");
  await message.click();
  await expect(
    page.locator(HEADERS).filter({ hasText: "Message" })
  ).toHaveCount(0);
  await message.click();
  await expect(
    page.locator(HEADERS).filter({ hasText: "Message" })
  ).toHaveCount(1);
  await page.keyboard.press("Escape");
});

test("Display switches to the List layout and groups by due window", async ({
  page,
}, info) => {
  await openList(page);
  await page.getByRole("button", { name: "Display" }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("button", { name: "Grouping, No grouping" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Due window" }).click();
  const menu = page.locator('[data-design="todo-display-menu"]');
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden({ timeout: 500 });
  }).toPass();
  await expect(page.locator(HEADERS).first()).toBeHidden();
  const groups = page.locator('[data-design="todo-group"]');
  await expect(groups).toHaveText([OVERDUE_1, LATER_1]);
  await expect(page.locator('[data-design="todo-group-add"]')).toHaveCount(0);
  await expect(page.locator(TITLES)).toHaveText([
    "Ship the sheet",
    "Book the parity run",
  ]);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({
      path: info.outputPath(`list-due-window-${colorScheme}.png`),
    });
  }
  await page.reload();
  await expect(page.locator(TITLES)).toHaveCount(2, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.locator(HEADERS).first()).toBeHidden();
  await page.getByRole("button", { name: "Display" }).click();
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(HEADERS).first()).toBeVisible();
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

test("New item creates the title, due date and message in one Slack write", async ({
  page,
}) => {
  await openList(page, launch.id);
  await page.locator('[data-design="todo-new-item"]').click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await dialog.getByRole("textbox", { name: "Item title" }).fill("Draft kept");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.locator('[data-design="todo-new-item"]').click();
  const title = dialog.getByRole("textbox", { name: "Item title" });
  await expect(title).toHaveValue("Draft kept");
  await title.fill("Send the parity notes");
  await title.press("Enter");
  const notes = dialog.getByRole("textbox", { name: "Context" });
  await expect(notes).toBeFocused();
  await notes.fill("Bring the parity report");
  await dialog.getByRole("button", { name: "Due date" }).click();
  await pickDay(page);
  await dialog.getByRole("button", { name: "Attach" }).click();
  await page
    .getByRole("textbox", { name: ATTACH_SEARCH })
    .fill(permalink(message));
  await page.getByRole("menuitem", { name: "Link this message" }).click();
  await page.screenshot({
    path: test.info().outputPath("new-item-filled.png"),
  });
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/lists/${launch.id}/items`)
  );
  await dialog.getByRole("button", { name: "Create item" }).click();
  const { id } = await (await created).json();
  await expect(dialog).toHaveCount(0);
  await expect(row(page, "Send the parity notes")).toBeVisible();
  await expect(async () => {
    const cells = await cellsOf(id, launch.id);
    expect(JSON.stringify(cells?.Col0)).toContain("Send the parity notes");
    expect(cells?.Col3).toBeDefined();
    expect(JSON.stringify(cells?.Col4)).toContain(message.ts.replace(".", ""));
    expect(JSON.stringify(cells?.Col5)).toContain("Bring the parity report");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.locator('[data-design="todo-new-item"]').click();
  await expect(title).toHaveValue("");
});

test("Enter in the New item assignee search picks the highlighted person", async ({
  page,
}) => {
  await openList(page, launch.id);
  await page.locator('[data-design="todo-new-item"]').click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await dialog
    .getByRole("textbox", { name: "Item title" })
    .fill("Pick by Enter");
  await dialog.getByRole("button", { name: "Assignee" }).click();
  const search = page.getByRole("textbox", { name: "Find a person" });
  await search.fill("bob");
  await search.press("Enter");
  await expect(dialog).toContainText("Bob Baker");
  await expect(search).toHaveValue("");
  await page.screenshot({
    path: test.info().outputPath("new-item-assignee-enter.png"),
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(row(page, "Pick by Enter")).toHaveCount(0);
});

test("New item takes a typed date and Create more keeps the dialog for the next", async ({
  page,
}, info) => {
  await openList(page, launch.id);
  await page.locator('[data-design="todo-new-item"]').click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  const title = dialog.getByRole("textbox", { name: "Item title" });
  await title.fill("Typed date one");
  await dialog.getByRole("button", { name: "Due date" }).click();
  const typed = page.getByRole("combobox", { name: "Type a date" });
  await expect(typed).toBeFocused();
  await typed.fill("fri");
  await expect(page.getByRole("option", { name: FRIDAY })).toBeVisible();
  await expect(page.getByRole("option", { name: NEXT_FRIDAY })).toBeVisible();
  await typed.fill("tomorrow");
  await expect(page.getByRole("option", { name: TOMORROW })).toHaveAttribute(
    "aria-selected",
    "true"
  );
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({
      path: info.outputPath(`typed-date-${colorScheme}.png`),
    });
  }
  await typed.press("Enter");
  await expect(dialog.getByRole("button", { name: "Due date" })).toHaveCount(0);
  await dialog.getByRole("switch", { name: "Create more" }).click();
  const createdIds: string[] = [];
  for (const name of ["Typed date one", "Typed date two"]) {
    if (name !== "Typed date one") {
      await title.fill(name);
    }
    const created = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith(`/lists/${launch.id}/items`)
    );
    await dialog.getByRole("button", { name: "Create item" }).click();
    createdIds.push((await (await created).json()).id);
    await expect(title).toHaveValue("");
    await expect(title).toBeFocused();
    await expect(dialog.getByRole("button", { name: "Due date" })).toHaveCount(
      0
    );
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({
      path: info.outputPath(`create-more-${colorScheme}.png`),
    });
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(row(page, "Typed date one")).toBeVisible();
  await expect(row(page, "Typed date two")).toBeVisible();
  await expect(async () => {
    for (const id of createdIds) {
      expect((await cellsOf(id, launch.id))?.Col3).toBeDefined();
    }
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

const PANE_GUTTER = 32;
const PANE_SIZES = [
  ["wide-light", 2200, "light"],
  ["wide-dark", 2200, "dark"],
  ["narrow-dark", 1000, "dark"],
] as const;

test("the pane edits Context in the message edit card", async ({ page }) => {
  const itemId = launch.itemIds[0] ?? "";
  await openList(page, launch.id);
  await row(page, "Plan the launch")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const field = pane
    .locator('[data-design="todo-pane-field"]')
    .filter({ hasText: "Context" });
  const editor = field.getByRole("textbox", { name: "Context" });
  await field.getByRole("button").click();
  await expect(editor).toBeFocused();
  await editor.pressSequentially("Dropped draft");
  await editor.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(field).not.toContainText("Dropped draft");
  await field.getByRole("button").click();
  await editor.pressSequentially("Check the rollout plan");
  await expect(field.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(field.getByText("Esc to cancel · ↵ to save")).toHaveCount(0);
  for (const [name, width, colorScheme] of PANE_SIZES) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme });
    const [paneBox, saveBox] = await Promise.all([
      pane.boundingBox(),
      field.getByRole("button", { name: "Save" }).boundingBox(),
    ]);
    expect(
      (paneBox?.x ?? 0) +
        (paneBox?.width ?? 0) -
        ((saveBox?.x ?? 0) + (saveBox?.width ?? 0))
    ).toBeLessThan(PANE_GUTTER);
    await pane.screenshot({
      path: test.info().outputPath(`pane-context-editing-${name}.png`),
    });
  }
  await page.emulateMedia({ colorScheme: "light" });
  await field.getByRole("button", { name: "Save" }).click();
  await expect(editor).toHaveCount(0);
  await expect(field).toContainText("Check the rollout plan");
  await expect(async () => {
    expect(JSON.stringify((await cellsOf(itemId, launch.id))?.Col5)).toContain(
      "Check the rollout plan"
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await pane.screenshot({
    path: test.info().outputPath("pane-context-saved.png"),
  });
  await field.getByRole("button").click();
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await editor.press("Enter");
  await expect(editor).toHaveCount(0);
  await expect(field).toContainText("Add");
});

const PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const attachedIds = async (itemId: string) => {
  const cell = (await cellsOf(itemId, assets.id))?.Col2;
  const ids = cell?.attachment;
  return Array.isArray(ids) ? ids : [];
};

test("the pane attaches files to the item's Files field, from the picker and a paste into Context", async ({
  page,
}) => {
  const itemId = assets.itemIds[0] ?? "";
  await openList(page, assets.id);
  await row(page, "Brief the press")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const files = pane
    .locator('[data-design="todo-pane-field"]')
    .filter({ hasText: "Files" });
  const tiles = files.locator('[data-design="todo-file"]');
  await expect(files.getByRole("button", { name: "Add files" })).toBeVisible();
  await files.locator('input[type="file"]').setInputFiles({
    name: "mockup.png",
    mimeType: "image/png",
    buffer: Buffer.from(PIXEL_PNG, "base64"),
  });
  await expect(tiles).toHaveCount(1, { timeout: SYNC_TIMEOUT_MS });
  await expect(async () => {
    expect(await attachedIds(itemId)).toHaveLength(1);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });

  const context = pane
    .locator('[data-design="todo-pane-field"]')
    .filter({ hasText: "Context" });
  await context.getByRole("button").click();
  const editor = context.getByRole("textbox", { name: "Context" });
  await expect(editor).toBeFocused();
  await editor.evaluate((node, encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
    node.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      })
    );
  }, PIXEL_PNG);
  await expect(tiles).toHaveCount(2, { timeout: SYNC_TIMEOUT_MS });
  await expect(async () => {
    expect(await attachedIds(itemId)).toHaveLength(2);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await editor.press("Escape");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await pane.screenshot({
      path: test.info().outputPath(`pane-files-${colorScheme}.png`),
    });
  }
  await page.emulateMedia({ colorScheme: "light" });

  const [kept] = await attachedIds(itemId).then((ids) => ids.slice(1));
  await tiles.first().hover();
  await tiles.first().getByRole("button", { name: "Remove file" }).click();
  await expect(tiles).toHaveCount(1);
  await expect(async () => {
    expect(await attachedIds(itemId)).toEqual([kept]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.reload();
  await expect(tiles).toHaveCount(1, { timeout: SYNC_TIMEOUT_MS });
});

test("a list without a Files field takes a dropped file as a link in Context", async ({
  page,
}) => {
  const itemId = notes.itemIds[0] ?? "";
  await openList(page, notes.id);
  await row(page, "Review the mockup")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const fields = pane.locator('[data-design="todo-pane-fields"]');
  const context = pane
    .locator('[data-design="todo-pane-field"]')
    .filter({ hasText: "Context" });
  const dropped = await page.evaluateHandle((encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "mockup.png", { type: "image/png" }));
    return data;
  }, PIXEL_PNG);
  await fields.dispatchEvent("dragover", { dataTransfer: dropped });
  await expect(pane.getByText("Add to Context")).toBeVisible();
  await fields.dispatchEvent("drop", { dataTransfer: dropped });
  await expect(context.getByRole("link", { name: "mockup.png" })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(async () => {
    expect(JSON.stringify((await cellsOf(itemId, notes.id))?.Col1)).toContain(
      "mockup.png"
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await pane.screenshot({
      path: test.info().outputPath(`pane-context-file-${colorScheme}.png`),
    });
  }
  await page.reload();
  await expect(context.getByRole("link", { name: "mockup.png" })).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("Create item on a message prefills its text and link", async ({
  page,
}) => {
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&message=${message.ts}`
  );
  const card = page
    .locator('[data-design="message"], article, li')
    .filter({ hasText: PINNED_TEXT })
    .last();
  await expect(card).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await card.hover();
  await card.getByRole("button", { name: "More actions" }).first().click();
  await page.getByRole("menuitem", { name: "Create item" }).click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await expect(dialog.getByRole("textbox", { name: "Item title" })).toHaveValue(
    PINNED_TEXT
  );
  await expect(dialog.locator('[data-design="todo-new-link"]')).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Create item" })).toBeEnabled(
    { timeout: SYNC_TIMEOUT_MS }
  );
  const source = dialog.getByRole("button", {
    name: "Alice Archer in #general",
    exact: true,
  });
  await expect(source).toBeVisible();
  const url = page.url();
  const preview = page.locator('[data-design="todo-message-preview"]');
  await source.hover();
  await expect(preview).toContainText(PINNED_TEXT);
  await expect(preview).toContainText("Alice Archer");
  await expect(preview.locator("time")).toBeVisible();
  expect(page.url()).toBe(url);
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    await page.screenshot({
      animations: "disabled",
      path: test.info().outputPath(`new-item-from-message-${theme}.png`),
    });
  }
  await dialog.getByRole("textbox", { name: "Item title" }).focus();
  await page.mouse.move(0, 0);
  await expect(preview).toBeHidden();
  await dialog.getByRole("button", { name: "Remove message" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(source).toBeFocused();
  await expect(preview).toContainText(PINNED_TEXT);
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Item title" })).toHaveValue(
    PINNED_TEXT
  );
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/lists/${launch.id}/items`)
  );
  await page.keyboard.press("ControlOrMeta+Alt+Enter");
  const { id } = await (await created).json();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("complementary", { name: "Item details" })
  ).toBeVisible();
  await expect(async () => {
    expect(JSON.stringify((await cellsOf(id, launch.id))?.Col4)).toContain(
      message.ts.replace(".", "")
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
});

test("message emoji survive Todo creation, title editing and reload", async ({
  page,
}) => {
  const title = "any new avazal features ppl want 🤓 👋🏽";
  const posted = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: "any new avazal features ppl want :nerd_face: :wave::skin-tone-4:",
    user: SLACK.alice,
  });
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&message=${posted.ts}`
  );
  const card = page
    .locator("article")
    .filter({ hasText: "any new avazal features ppl want" })
    .last();
  await expect(card).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await card.hover();
  await card.getByRole("button", { name: "More actions" }).first().click();
  await page.getByRole("menuitem", { name: "Create item" }).click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await expect(dialog.getByRole("textbox", { name: "Item title" })).toHaveValue(
    title
  );
  const capture = async (state: string) => {
    for (const theme of ["light", "dark"] as const) {
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
        document.documentElement.style.colorScheme = value;
      }, theme);
      await page.screenshot({
        animations: "disabled",
        path: test.info().outputPath(`emoji-${state}-${theme}.png`),
      });
    }
  };
  await capture("create");
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/lists/${launch.id}/items`)
  );
  await dialog.getByRole("button", { name: "Create item" }).click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const { id } = await response.json();
  await expect(dialog).toHaveCount(0);
  await expect(async () => {
    expect(JSON.stringify((await cellsOf(id, launch.id))?.Col0)).toContain(
      title
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await openList(page, launch.id);
  await row(page, title)
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const heading = pane.locator('[data-design="todo-pane-title"] button').last();
  await expect(heading).toHaveText(title);
  await heading.click();
  const editor = pane.getByRole("textbox", { name: "Rename item" });
  await expect(editor).toHaveValue(title);
  await capture("edit");
  const edited = `${title} edited 👍`;
  await editor.fill(edited);
  await editor.press("Enter");
  await expect(heading).toHaveText(edited);
  await expect(async () => {
    expect(JSON.stringify((await cellsOf(id, launch.id))?.Col0)).toContain(
      edited
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.reload();
  await expect(heading).toHaveText(edited, { timeout: SYNC_TIMEOUT_MS });
  await heading.click();
  await expect(editor).toHaveValue(edited);
  await editor.press("Escape");
  await capture("saved");
});

test("an item whose document link fails still saves and opens to fix the link", async ({
  page,
}) => {
  const name = "Parity review notes";
  const document = await page.request.post("/v1/documents", {
    data: { kind: "file", name, parentId: null, markdown: "Notes" },
  });
  expect(document.ok()).toBe(true);
  await page.route(WORK_DOCUMENTS_API, (route) =>
    route.request().method() === "GET"
      ? route.fallback()
      : route.fulfill({ status: 403 })
  );
  await openList(page, launch.id);
  await page.locator('[data-design="todo-new-item"]').click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await dialog
    .getByRole("textbox", { name: "Item title" })
    .fill("Review the parity PR");
  await dialog.getByRole("button", { name: "Attach" }).click();
  await page.getByRole("textbox", { name: ATTACH_SEARCH }).fill(name);
  await page.getByRole("menuitem", { name }).click();
  await expect(dialog.getByText(name)).toBeVisible();
  await dialog.getByRole("button", { name: "Create item" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Item created, but a link didn’t save")
  ).toBeVisible();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    "Review the parity PR"
  );
  await expect(row(page, "Review the parity PR")).toHaveCount(1);
  await page.unrouteAll({ behavior: "wait" });
});

const FUZZ_SEEDS = (process.env.FUZZ_SEEDS ?? "1,2,3").split(",").map(Number);
const FUZZ_STEPS = Number(process.env.FUZZ_STEPS ?? "30");

for (const seed of FUZZ_SEEDS) {
  test(`New item survives fuzz seed ${seed}`, async ({ page }) => {
    test.setTimeout(FUZZ_STEPS * 6000 + 60_000);
    const log = await runNewItemFuzz({
      cells: (itemId) => cellsOf(itemId, launch.id),
      listId: launch.id,
      messageTs: message.ts,
      messageUrl: permalink(message),
      open: () => openList(page, launch.id),
      page,
      seed,
      steps: FUZZ_STEPS,
    });
    console.log(`fuzz seed ${seed}\n${log.join("\n")}`);
  });
}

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
  const back = page.getByRole("button", { name: "Back to Todo" });
  await expect(back).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("back-to-todo.png") });
  await back.click();
  await expect(page).toHaveURL(new RegExp(`panel=list(%3A|:)${list.id}`));
  await expect(
    row(page, "Ship the sheet").locator("button[data-cell]").first()
  ).toBeFocused();
});

const OLDER_TEXT = "Kickoff notes from the first week";
const ARCHIVED_TEXT = "Kickoff notes from last year";
const THREAD_REPLY_TEXT = "Done, transfer will do this in one step";
const NEWER_COUNT = 60;
const DAY_SECONDS = 86_400;
const ARCHIVED_DAYS = 400;
const PILL = '[data-design="todo-message"] button[data-cell]';

const seedMessageList = (title: string, posted: Posted) =>
  slackControl<SeededList>("/list", {
    title,
    user: SLACK.bob,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col4", name: "Message", type: "message" },
    ],
    items: [
      {
        fields: {
          Col0: { text: "Revisit the kickoff" },
          Col4: { message: [{ value: permalink(posted) }] },
        },
      },
    ],
  });

const latestIds = async (page: Page) => {
  const response = await page.request.get(
    `/v1/chat/conversations/${generalId}/messages`
  );
  const body: { readonly messages: readonly { readonly id: string }[] } =
    await response.json();
  return body.messages.map((entry) => entry.id);
};

test("Go to message opens a message far above the latest window in view, without shifting", async ({
  page,
}) => {
  test.setTimeout(SYNC_TIMEOUT_MS * 2);
  const older = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: OLDER_TEXT,
    user: SLACK.bob,
  });
  let newest = older;
  for (let index = 0; index < NEWER_COUNT; index += 1) {
    newest = await slackControl<Posted>("/post", {
      channel: SLACK.general,
      text: `Standup note ${index + 1}`,
      user: SLACK.alice,
    });
  }
  await page.goto("/");
  await expect(async () => {
    const ids = await latestIds(page);
    expect(ids).toContain(newest.ts);
    expect(ids).not.toContain(older.ts);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const sheet = await seedMessageList("Kickoff todo", older);
  await recordShifts(page);
  await openList(page, sheet.id);
  await expectNoShift(page, "Go to an older message", async () => {
    await syntheticClick(page.locator(PILL).first());
    await expect(page.getByText(OLDER_TEXT)).toBeInViewport();
  });
  await expect(page).toHaveURL(
    new RegExp(`message=(%22)?${older.ts.replace(".", "\\.")}`)
  );
  await expect(page.getByText("This message is unavailable.")).toHaveCount(0);
});

test("Go to message opens the thread of a reply linked without its thread", async ({
  page,
}) => {
  const root = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: "Where are we on the transfer tooling?",
    user: SLACK.alice,
  });
  const reply = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: THREAD_REPLY_TEXT,
    user: SLACK.bob,
    threadTs: root.ts,
  });
  const sheet = await seedMessageList("Reply todo", reply);
  await openList(page, sheet.id);
  await expect(async () => {
    await syntheticClick(page.locator(PILL).first());
    await expect(page).toHaveURL(
      new RegExp(`thread=(%22)?${root.ts.replace(".", "\\.")}`),
      { timeout: 2000 }
    );
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(page.getByText(THREAD_REPLY_TEXT).first()).toBeVisible();
  await expect(page.getByText("That message isn't available")).toHaveCount(0);
});

test("in a browser a message Avazal never imported stays on the sheet and offers Slack, without shifting", async ({
  page,
}) => {
  const archived = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: ARCHIVED_TEXT,
    user: SLACK.bob,
    ts: `${Math.floor(Date.now() / 1000) - ARCHIVED_DAYS * DAY_SECONDS}.000100`,
  });
  const sheet = await seedMessageList("Archive todo", archived);
  await recordShifts(page);
  await openList(page, sheet.id);
  await row(page, "Revisit the kickoff")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await pane.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Go to message" }).click();
  await expect(page.getByText("That message isn't available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open in Slack" })).toHaveCount(
    0
  );
  await pane.getByRole("button", { name: "Close pane" }).click();
  await expectNoShift(page, "Go to an unimported message", async () => {
    await syntheticClick(page.locator(PILL).first());
    await expect(page.getByText("That message isn't available")).toBeVisible();
  });
  await expect(
    page.getByRole("button", { name: "Open in Slack" })
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`panel=list(%3A|:)${sheet.id}`));
  await expect(page).not.toHaveURL(MESSAGE_PARAM);
  await expect(page.locator(TITLES).first()).toBeVisible();
});

test("the pane shows the linked message as a card that opens it", async ({
  page,
}, info) => {
  await openList(page);
  await row(page, "Ship the sheet")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  const card = pane.locator('[data-design="todo-message-card"]');
  await expect(card).toContainText(PINNED_TEXT, { timeout: SYNC_TIMEOUT_MS });
  await expect(card).toContainText("general");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await pane.screenshot({
      path: info.outputPath(`todo-pane-${colorScheme}.png`),
    });
  }
  await card.getByRole("button", { name: "Go to message" }).click();
  await expect(
    page.getByRole("region", { name: "Split pane" }).getByText(PINNED_TEXT)
  ).toBeVisible();
});

const SLOW_LIST_MS = 4000;

const itemUrl = (itemId: string) =>
  `https://fake.slack.com/lists/T0FAKE/${list.id}?record_id=${itemId}`;
const OF_2 = /\d of 2/;
const SHARED_CARD = /Ship the sheet.*Item in Todo/;

const shareItem = async (itemId: string) => {
  const cells = (await cellsOf(itemId)) ?? {};
  const url = itemUrl(itemId);
  return slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: `One for you ${url}`,
    user: SLACK.bob,
    extra: {
      attachments: [
        {
          from_url: url,
          original_url: url,
          file_id: list.id,
          author_name: "Todo",
          list_record: {
            record: {
              record_id: itemId,
              fields: Object.entries(cells).map(([column, cell]) => ({
                column_id: column,
                key: column,
                ...cell,
              })),
            },
            schema: TODO_SCHEMA,
          },
        },
      ],
    },
  });
};

test("a shared item and its chip open the item in a split pane, and its message chip opens the message", async ({
  page,
}) => {
  const [itemId = ""] = list.itemIds;
  const shared = await shareItem(itemId);
  await page.route(`**/lists/${list.id}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, SLOW_LIST_MS));
    await route.continue().catch(() => undefined);
  });
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&message=${shared.ts}`
  );
  const card = page
    .locator('[data-design="message"], article, li')
    .filter({ hasText: "Item in Todo" })
    .last();
  await expect(card.getByText("Item in Todo")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  await page.screenshot({ path: test.info().outputPath("shared-card.png") });
  const split = page.locator(SPLIT_CARD);
  const pane = split.getByRole("complementary", { name: "Item details" });
  const header = pane.locator('[data-design="todo-pane-header"]');
  const opened = Date.now();
  await card.getByRole("link", { name: SHARED_CARD }).click();
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    "Ship the sheet",
    { timeout: SLOW_LIST_MS / 4 }
  );
  await expect(pane.locator('[data-design="todo-pane-fields"]')).toContainText(
    "Assignee"
  );
  await expect(pane.locator("[data-skeleton]")).toHaveCount(0);
  test.info().annotations.push({
    type: "pane ready ms",
    description: String(Date.now() - opened),
  });
  await expect(split).toHaveCount(1);
  await expect(
    page
      .locator('[data-pane-card="main"]')
      .getByRole("complementary", { name: "Item details" })
  ).toHaveCount(0);
  await expect(page).not.toHaveURL(ITEM_PARAM);
  await page.screenshot({ path: test.info().outputPath("shared-pane.png") });
  await expect(header).toContainText(OF_2, { timeout: SYNC_TIMEOUT_MS });
  await page.unroute(`**/lists/${list.id}`);
  await header.getByRole("button", { name: "Close pane" }).click();
  await expect(split).toHaveCount(0);

  await card.locator(`a[title="${itemUrl(itemId)}"]`).click();
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    "Ship the sheet"
  );
  await expect(split).toHaveCount(1);
  await expect(page).not.toHaveURL(ITEM_PARAM);
  await expect(header).toContainText(OF_2);
  await page.screenshot({ path: test.info().outputPath("chip-pane.png") });
  await header.getByRole("button", { name: "Close pane" }).click();
  await expect(split).toHaveCount(0);
  await card.locator('button:has([data-design="todo-ref"])').click();
  await expect(page).toHaveURL(
    new RegExp(`message=(%22)?${message.ts.replace(".", "\\.")}`)
  );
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

test("retrying a comment with a lost response reuses the Slack reply", async ({
  page,
}) => {
  await openList(page);
  await row(page, "Ship the sheet")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(
    pane.getByText("Sheet comment 16", { exact: true })
  ).toBeVisible();
  const [itemId = ""] = list.itemIds;
  const channel = `C${list.id.slice(1)}`;
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  const raw = await slackApi(token, "conversations.replies", {
    channel,
    ts: `${list.id}-${itemId}`,
  });
  const root = Array.isArray(raw.messages) ? raw.messages[0]?.ts : undefined;
  expect(typeof root).toBe("string");
  const commentsUrl = "**/items/*/comments";
  const submitted: {
    clientMessageId: string;
    firstAttemptAt: string;
    retry: boolean;
  }[] = [];
  const slackRequests = () =>
    slackControl<
      readonly { method: string; params: Record<string, unknown> }[]
    >("/requests");
  const reply = "This reply reached Slack before the connection dropped";
  await page.route(commentsUrl, async (route) => {
    if (route.request().method() !== "POST") {
      return route.fallback();
    }
    const attempt = route
      .request()
      .postDataJSON() as (typeof submitted)[number];
    const { clientMessageId, retry } = attempt;
    submitted.push(attempt);
    if (submitted.length !== 1) {
      expect(retry).toBe(true);
      return route.fallback();
    }
    expect(retry).toBe(false);
    expect(
      await slackApi(token, "chat.postMessage", {
        channel,
        thread_ts: String(root),
        text: reply,
        client_msg_id: clientMessageId,
      })
    ).toMatchObject({ ok: true, message: { client_msg_id: clientMessageId } });
    return route.abort();
  });
  const composer = pane.getByRole("textbox", { name: "Add a comment…" });
  await composer.fill(reply);
  await composer.press("Enter");
  await expect(page.getByText("Comment not confirmed")).toBeVisible();
  await expect(composer).toHaveText(reply);
  const beforeRetry = (await slackRequests()).length;
  await composer.press("Enter");
  await expect(composer).toHaveText("");
  await expect(
    pane
      .locator('[data-design="todo-comments"]')
      .getByText(reply, { exact: true })
  ).toHaveCount(1);
  const [first] = submitted;
  if (first === undefined) {
    throw new Error("Expected the first comment attempt");
  }
  expect(submitted).toEqual([first, { ...first, retry: true }]);
  const calls = await slackRequests();
  expect(
    calls.filter(
      (call) =>
        call.method === "chat.postMessage" &&
        call.params.client_msg_id === first.clientMessageId
    )
  ).toHaveLength(1);
  expect(
    calls
      .slice(beforeRetry)
      .filter((call) => call.method === "conversations.replies")
  ).toEqual([
    expect.objectContaining({
      params: expect.objectContaining({
        oldest: ((Date.parse(first.firstAttemptAt) - 5000) / 1000).toFixed(3),
        limit: "15",
      }),
    }),
  ]);

  const beforeIncomplete = calls.length;
  const response = await page.request.post(
    `/v1/chat/conversations/${generalId}/lists/${list.id}/items/${itemId}/comments`,
    {
      data: {
        content: { blocks: [] },
        clientMessageId: crypto.randomUUID(),
        firstAttemptAt: new Date(
          Date.parse(first.firstAttemptAt) - 3_600_000
        ).toISOString(),
        retry: true,
      },
    }
  );
  expect(response.ok()).toBe(false);
  expect(await response.json()).toMatchObject({
    _tag: "ChatRejected",
    outcome: "unknown",
  });
  expect(
    (await slackRequests())
      .slice(beforeIncomplete)
      .filter(
        (call) =>
          call.method === "conversations.replies" ||
          call.method === "chat.postMessage"
      )
      .map((call) => call.method)
  ).toEqual(["conversations.replies"]);
});

test("an uncertain comment can post against a cold server cache", async ({
  page,
}) => {
  const cold = await seedList(message);
  const [itemId] = cold.itemIds;
  const clientMessageId = crypto.randomUUID();
  const attempt = new Date(Date.now() + 6000);
  const res = await page.request.post(
    `/v1/chat/conversations/${generalId}/lists/${cold.id}/items/${itemId}/comments`,
    {
      data: {
        clientMessageId,
        content: textSection("Cold resend"),
        firstAttemptAt: attempt.toISOString(),
        retry: true,
      },
    }
  );
  expect(res.ok(), await res.text()).toBe(true);
  const calls =
    await slackControl<
      readonly { method: string; params: Record<string, unknown> }[]
    >("/requests");
  const listCalls = calls.filter(
    (call) => call.params.channel === `C${cold.id.slice(1)}`
  );
  expect(
    listCalls.filter((call) => call.method === "conversations.replies")
  ).toEqual([
    expect.objectContaining({
      params: expect.objectContaining({
        ts: `${cold.id}-${itemId}`,
        oldest: ((attempt.getTime() - 5000) / 1000).toFixed(3),
      }),
    }),
  ]);
  expect(
    listCalls.filter(
      (call) =>
        call.method === "chat.postMessage" &&
        call.params.client_msg_id === clientMessageId
    )
  ).toHaveLength(1);
  expect(
    listCalls.filter((call) => call.method === "conversations.history")
  ).toHaveLength(1);
});

test("a legacy desktop comment page does not replace the browser's paginated page", async ({
  page,
}) => {
  await openList(page);
  const [itemId = ""] = list.itemIds;
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  const raw = await slackApi(token, "conversations.replies", {
    channel: `C${list.id.slice(1)}`,
    ts: `${list.id}-${itemId}`,
  });
  if (!Array.isArray(raw.messages)) {
    throw new Error("Expected Slack's raw comment thread");
  }
  const commentsUrl = `/v1/chat/conversations/${generalId}/lists/${list.id}/items/${itemId}/comments`;
  const legacy = await page.request.post(`${commentsUrl}/thread`, {
    data: { messages: raw.messages.slice(0, 3), more: true },
  });
  expect(legacy.ok()).toBe(true);
  expect(await legacy.json()).toMatchObject({
    messages: [expect.anything(), expect.anything()],
    more: true,
    nextCursor: null,
  });

  await row(page, "Ship the sheet")
    .locator('[data-design="todo-title"] button[data-cell]')
    .click();
  const pane = page.getByRole("complementary", { name: "Item details" });
  await expect(
    pane.getByText("Sheet comment 16", { exact: true })
  ).toBeVisible();
  await expect(pane.getByText("Sheet comment 1", { exact: true })).toHaveCount(
    0
  );
  await pane.getByRole("button", { name: "Load older" }).click();
  await expect(
    pane.getByText("Sheet comment 1", { exact: true })
  ).toBeVisible();
});

const succeeded = (value: unknown) => ({ _tag: "Success", value });
const refused = (reason: string) => ({
  _tag: "Failure",
  cause: { _tag: "Fail", error: { _tag: "SlackNotDone", reason } },
});

/* Stands in for the desktop app's bridge: its Slack session is the fake, reached from the test process. */
const desktopThroughFake = async (
  page: Page,
  asked: DesktopAsk[],
  refusing: ReadonlySet<string> = new Set()
) => {
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  await page.exposeFunction(
    "e2eDesktopCall",
    async (_channel: string, input: Readonly<Record<string, unknown>>) => {
      asked.push({ channel: String(input._tag), input });
      if (refusing.has(String(input._tag))) {
        return refused("invalid_arguments");
      }
      if (input._tag === "WriteListView") {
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
          ? succeeded(viewId)
          : refused(String(saved.error));
      }
      if (input._tag === "SetListItemArchived") {
        const set = await slackApi(
          token,
          LIST_RECORD_ARCHIVE,
          listRecordArchiveParams(
            String(input.fileId),
            String(input.itemId),
            input.archived === true
          )
        );
        return set.ok === true
          ? succeeded(undefined)
          : refused(String(set.error));
      }
      if (input._tag === "ReadListComments") {
        const fileId = String(input.fileId);
        const read = await slackApi(token, "conversations.replies", {
          channel: `C${fileId.slice(1)}`,
          ts: `${fileId}-${String(input.itemId)}`,
        });
        return read.ok === true
          ? succeeded({
              messages: read.messages,
              hasMore: false,
              nextCursor: null,
            })
          : refused(String(read.error));
      }
      const posted = await slackApi(token, "chat.postMessage", {
        channel: String(input.conversationId),
        text: plainOf(input.content),
        ...(input.threadRootId === null
          ? {}
          : { thread_ts: String(input.threadRootId) }),
      });
      return posted.ok === true
        ? succeeded({ messageId: posted.ts, message: posted.message })
        : refused(String(posted.error));
    }
  );
  await page.addInitScript(() => {
    sessionStorage.setItem("avazal:launched", "1");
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
    channel: "ReadListComments",
    input: expect.objectContaining({ fileId: list.id, itemId }),
  });
  await pane.getByRole("textbox", { name: "Add a comment…" }).fill(REPLY);
  await page.keyboard.press("Enter");
  await expect(pane.getByText(REPLY)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  expect(asked.find((entry) => entry.channel === "SendMessage")?.input).toEqual(
    expect.objectContaining({
      conversationId: `C${list.id.slice(1)}`,
      threadRootId: expect.any(String),
    })
  );
  await page.reload();
  await expect(pane.getByText(REPLY)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
});

const archivedInSlack = async () => {
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  const read = await slackApi(token, "slackLists.items.list", {
    list_id: list.id,
    archived: "true",
  });
  return (read.items as readonly { readonly id: string }[]).map(
    (item) => item.id
  );
};

test("inside the desktop app archiving an item archives it in Slack and restoring brings it back", async ({
  page,
}) => {
  const asked: DesktopAsk[] = [];
  await desktopThroughFake(page, asked);
  await openList(page);
  const title = "Book the parity run";
  const [, itemId = ""] = list.itemIds;
  const target = row(page, title);
  await target.hover();
  await target.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(target).toHaveCount(0);
  await expect(async () => {
    expect(await archivedInSlack()).toEqual([itemId]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  expect(
    asked.find((entry) => entry.channel === "SetListItemArchived")?.input
  ).toEqual(
    expect.objectContaining({ fileId: list.id, itemId, archived: true })
  );
  await page.reload();
  await page.getByRole("tab", { name: ARCHIVED_1 }).click();
  await expect(target).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await target.locator('[data-design="todo-title"] button[data-cell]').focus();
  await page.keyboard.press("a");
  await expect(page.getByText("Restored", { exact: true })).toBeVisible();
  await expect(async () => {
    expect(await archivedInSlack()).toEqual([]);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.reload();
  await expect(row(page, title)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await expect(page.getByRole("tab", { name: ARCHIVED })).toHaveCount(0);
});

test("inside the desktop app an item still archives when Slack refuses, and says why", async ({
  page,
}) => {
  await desktopThroughFake(page, [], new Set(["SetListItemArchived"]));
  await openList(page);
  const title = "Book the parity run";
  const target = row(page, title);
  await target.hover();
  await target.getByRole("button", { name: "Item actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(target).toHaveCount(0);
  await expect(
    page.getByText(
      "Archived here, but not in Slack: Slack said invalid_arguments"
    )
  ).toBeVisible();
  await expect(page.getByText("Couldn't archive the item")).toHaveCount(0);
  expect(await archivedInSlack()).toEqual([]);
  await page.reload();
  await page.getByRole("tab", { name: ARCHIVED_1 }).click();
  await expect(target).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await target.locator('[data-design="todo-title"] button[data-cell]').focus();
  await page.keyboard.press("a");
  await expect(
    page.getByText(
      "Restored here, but not in Slack: Slack said invalid_arguments"
    )
  ).toBeVisible();
  await page.reload();
  await expect(row(page, title)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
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
    await clearSort(page);
  }
  await expect(chips).toHaveCount(1);
  await expect(
    page.getByRole("group", { name: "Assignee is me" })
  ).toBeVisible();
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
    await openDisplay(page);
    await expect(
      page.getByRole("button", { name: "Direction, latest first" })
    ).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await expect(
    page.getByRole("button", { name: "Ordering, Due date" })
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(chips).toHaveCount(0);
  await expect(save).toHaveCount(0);
});

test("a teammate's edit in Slack appears in the open list without a reload", async ({
  page,
}) => {
  await openList(page);
  const renamed = "Book the parity run for Monday";
  await expect(row(page, "Book the parity run")).toHaveCount(1);
  const token = await slackControl<string>("/token", { user: SLACK.bob });
  const edited = await slackApi(token, "slackLists.items.update", {
    list_id: list.id,
    cells: JSON.stringify([
      {
        row_id: list.itemIds[1],
        column_id: "Col0",
        rich_text: [
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "text", text: renamed }],
              },
            ],
          },
        ],
      },
    ]),
  });
  expect(edited.ok).toBe(true);
  await expect(row(page, renamed)).toHaveCount(1, { timeout: 10_000 });
});
