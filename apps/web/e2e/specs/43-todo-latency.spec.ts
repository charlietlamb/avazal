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
import {
  installLatencyProbe,
  type Timing,
  timeTo,
  type Until,
} from "../todo-sheet/latency";
import { pickDay } from "../todo-sheet/pick-day";

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

const SLACK_MS = 250;
const BUDGET_MS = 64;
const OPEN_BUDGET_MS = 120;
const OPENS = /^(open item|comments shown)/;
const ITEMS = 60;
const MAIN = '[data-pane-card="main"]';
const SIDE = '[data-pane-card]:not([data-pane-card="main"])';
const ROW = '[data-design="todo-row"]';
const TITLES = `${MAIN} ${ROW} [data-design="todo-title"] button[data-cell]`;
const MENU = '[role="menu"]';
const COMPLETED = /Completed/;
const ALL_ITEMS = /All items/;
const OPEN = /^Open/;
const REMOVE_PRIORITY = /^Remove Priority/;
const GROUPING = /^Grouping/;
const SEARCH = /^Search/;
const CHOICES = (labels: readonly string[]) => ({
  format: "single_select",
  choices: labels.map((label, index) => ({
    value: `opt${index + 1}`,
    label,
    color: "blue",
  })),
});
const SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
  { id: "Col3", name: "Due date", type: "todo_due_date" },
  {
    id: "Col5",
    name: "Priority",
    type: "select",
    options: CHOICES(["High", "Medium", "Low"]),
  },
  {
    id: "Col6",
    name: "Stage",
    type: "select",
    options: CHOICES(["Backlog", "Doing", "Review"]),
  },
  { id: "Col7", name: "Context", type: "rich_text" },
];

const titleOf = (index: number) => `Task ${String(index + 1).padStart(2, "0")}`;

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };
const results: [string, Timing][] = [];

const idOf = (index: number) => list.itemIds[index] ?? "";
const cellOf = (index: number, column: string, card = MAIN) =>
  `${card} [data-cell="${idOf(index)}:${column}"]`;
const rowOf = (index: number) =>
  `${MAIN} ${ROW}:has([data-cell^="${idOf(index)}:"])`;

const openList = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
  );
  await expect(page.locator(TITLES).first()).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
};

const measure = async (
  page: Page,
  label: string,
  until: Until,
  act: () => Promise<unknown>
) => {
  const timing = await timeTo(page, until, act);
  results.push([label, timing]);
  await page.waitForTimeout(400);
  return timing;
};

test.use({ storageState: CHAT_STATE, viewport: { width: 1920, height: 1000 } });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 32 });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await page.evaluate(
    (id) =>
      fetch(`/v1/chat/workspaces/${id}/import`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      }),
    workspaceId
  );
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
  list = await slackControl<SeededList>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: SCHEMA,
    items: Array.from({ length: ITEMS }, (_, index) => ({
      fields: {
        Col0: { text: titleOf(index) },
        Col1: { checkbox: index % 6 === 5 },
        Col2: { user: [index % 2 === 0 ? SLACK.alice : SLACK.bob] },
        Col3: {
          date: [`2026-11-${String(20 + (index % 9)).padStart(2, "0")}`],
        },
        ...(index % 3 === 0 ? {} : { Col5: { select: [`opt${index % 3}`] } }),
        Col6: { select: ["opt1"] },
      },
      comments:
        index < 4
          ? [{ user: SLACK.bob, text: `Comment on ${titleOf(index)}` }]
          : [],
    })),
  });
  await context.close();
  await slackControl("/latency", { apiMs: SLACK_MS, fileMs: SLACK_MS });
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL === undefined) {
    return;
  }
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await disconnectSlack(browser);
  const lines = results.map(
    ([label, timing]) =>
      `| ${label} | ${Math.round(timing.ms)} | ${timing.commits} | ${timing.renders} | ${timing.top.map(([name, count]) => `${name}×${count}`).join(" ")} |`
  );
  console.log(
    `LATENCY\n| action | ms | commits | renders | top |\n|---|---|---|---|---|\n${lines.join("\n")}`
  );
});

test.beforeEach(async ({ page }) => {
  await installLatencyProbe(page);
});

test("table cells, row menu and keys", async ({ page }) => {
  test.setTimeout(180_000);
  await openList(page);
  await page.waitForTimeout(800);
  const main = page.locator(MAIN);

  await page.locator(cellOf(0, "Col0")).focus();
  await measure(
    page,
    "j moves to the next row",
    { kind: "focus", selector: `[data-cell="${idOf(1)}:Col0"]` },
    () => page.keyboard.press("j")
  );
  await measure(
    page,
    "k moves back",
    { kind: "focus", selector: `[data-cell="${idOf(0)}:Col0"]` },
    () => page.keyboard.press("k")
  );

  await page.locator(rowOf(1)).hover();
  await measure(
    page,
    "row menu opens",
    { kind: "shown", selector: '[data-design="todo-menu"]' },
    () => page.locator(`${rowOf(1)} [data-design="todo-actions"]`).click()
  );
  await page.keyboard.press("Escape");

  await measure(
    page,
    "priority menu opens (table)",
    { kind: "shown", selector: MENU },
    () => page.locator(cellOf(1, "Col5")).click()
  );
  await measure(
    page,
    "priority set (table)",
    { kind: "changed", selector: cellOf(1, "Col5") },
    () => page.getByRole("menuitemcheckbox", { name: "Low" }).click()
  );

  await measure(
    page,
    "select menu opens (table)",
    { kind: "shown", selector: MENU },
    () => page.locator(cellOf(1, "Col6")).click()
  );
  await measure(
    page,
    "select set (table)",
    { kind: "changed", selector: cellOf(1, "Col6") },
    () => page.getByRole("menuitemcheckbox", { name: "Review" }).click()
  );

  await measure(
    page,
    "assignee menu opens (table)",
    { kind: "shown", selector: MENU },
    () => page.locator(cellOf(1, "Col2")).click()
  );
  await measure(
    page,
    "assignee set (table)",
    { kind: "changed", selector: cellOf(1, "Col2") },
    () =>
      page
        .locator(`${MENU} [role="menuitemcheckbox"][aria-checked="false"]`)
        .first()
        .click()
  );
  await page.keyboard.press("Escape");

  await measure(
    page,
    "date picker opens (table)",
    { kind: "shown", selector: '[data-design="todo-date-picker"]' },
    () => page.locator(cellOf(1, "Col3")).click()
  );
  await measure(
    page,
    "due date set (table)",
    { kind: "changed", selector: cellOf(1, "Col3") },
    () => pickDay(page)
  );

  await measure(
    page,
    "mark done (table)",
    { kind: "attr", selector: rowOf(2), attr: "data-done" },
    () =>
      page.locator(rowOf(2)).getByRole("button", { name: "Mark done" }).click()
  );

  await page.locator(rowOf(3)).hover();
  await measure(
    page,
    "rename opens (table)",
    { kind: "shown", selector: `${MAIN} [data-design="todo-rename"]` },
    () => page.locator(rowOf(3)).getByRole("button", { name: "Rename" }).click()
  );
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Task 04 renamed");
  await measure(
    page,
    "rename saves (table)",
    { kind: "text", selector: cellOf(3, "Col0"), text: "Task 04 renamed" },
    () => page.keyboard.press("Enter")
  );

  await measure(
    page,
    "Context cell opens (table)",
    { kind: "shown", selector: `${MAIN} [contenteditable="true"]` },
    () => page.locator(cellOf(4, "Col7")).click()
  );
  await page.keyboard.type("Ship it");
  await measure(
    page,
    "Context cell saves (table)",
    { kind: "text", selector: cellOf(4, "Col7"), text: "Ship it" },
    () => page.keyboard.press("Enter")
  );
  await expect(main).toBeVisible();
});

test("pane fields, Context and comments", async ({ page }) => {
  test.setTimeout(180_000);
  await openList(page);
  await page.locator(cellOf(7, "Col0")).hover();
  await page.waitForTimeout(300);
  await measure(
    page,
    "open item pane (hovered)",
    {
      kind: "text",
      selector: `${SIDE} [data-design="todo-pane-title"]`,
      text: titleOf(7),
    },
    () => page.locator(cellOf(7, "Col0")).click()
  );
  await measure(
    page,
    "comments shown (first open)",
    {
      kind: "shown",
      selector: `${SIDE} [data-design="todo-comments"] [data-design="todo-comment"], ${SIDE} [data-design="todo-comments"] p`,
    },
    async () => {
      await page.locator(cellOf(6, "Col0")).hover();
      await page.waitForTimeout(400);
      await page.locator(cellOf(6, "Col0")).click();
    }
  );
  await page.locator(cellOf(0, "Col0")).hover();
  await page.waitForTimeout(400);
  await measure(
    page,
    "open item with comments (hovered)",
    {
      kind: "text",
      selector: `${SIDE} [data-design="todo-comments"]`,
      text: `Comment on ${titleOf(0)}`,
    },
    () => page.locator(cellOf(0, "Col0")).click()
  );

  await measure(
    page,
    "priority menu opens (pane)",
    { kind: "shown", selector: MENU },
    () => page.locator(cellOf(0, "Col5", SIDE)).click()
  );
  await measure(
    page,
    "priority set (pane)",
    { kind: "changed", selector: cellOf(0, "Col5", SIDE) },
    () => page.getByRole("menuitemcheckbox", { name: "High" }).click()
  );
  await measure(
    page,
    "date picker opens (pane)",
    { kind: "shown", selector: '[data-design="todo-date-picker"]' },
    () => page.locator(cellOf(0, "Col3", SIDE)).click()
  );
  await measure(
    page,
    "due date set (pane)",
    { kind: "changed", selector: cellOf(0, "Col3", SIDE) },
    () => pickDay(page)
  );

  const context = page
    .locator(`${SIDE} [data-design="todo-pane-field"]`)
    .filter({ hasText: "Context" });
  await measure(
    page,
    "Context editor opens (pane)",
    {
      kind: "shown",
      selector: `${SIDE} [role="textbox"][aria-label="Context"]`,
    },
    () => context.getByRole("button").first().click()
  );
  await page.keyboard.type("Check the rollout");
  await measure(
    page,
    "Context saves (pane)",
    {
      kind: "gone",
      selector: `${SIDE} [role="textbox"][aria-label="Context"]`,
    },
    () => context.getByRole("button", { name: "Save" }).click()
  );
  await expect(context).toContainText("Check the rollout");

  const composer = page
    .locator(SIDE)
    .getByRole("textbox", { name: "Add a comment…" });
  await composer.fill("Fresh comment");
  await measure(
    page,
    "comment posts (pane)",
    {
      kind: "text",
      selector: `${SIDE} [data-design="todo-comments"]`,
      text: "Fresh comment",
    },
    () => composer.press("Enter")
  );
  await measure(
    page,
    "mark done (pane)",
    {
      kind: "shown",
      selector: `${SIDE} [data-design="todo-pane-title"] [aria-label="Mark not done"]`,
    },
    () =>
      page
        .locator(`${SIDE} [data-design="todo-pane-title"]`)
        .getByRole("button", { name: "Mark done" })
        .click()
  );
});

test.describe("with motion", () => {
  test.use({
    reducedMotion: "no-preference",
    contextOptions: { reducedMotion: "no-preference" },
  });

  test("switching items keeps the open pane in place", async ({ page }) => {
    const header = `${SIDE} [data-design="todo-pane-header"]`;
    await openList(page);
    await page.locator(cellOf(12, "Col0")).click();
    await expect(
      page.locator(`${SIDE} [data-design="todo-pane-title"]`)
    ).toContainText(titleOf(12));
    await expect(
      page.locator(header).getByRole("button", { name: "Close pane" })
    ).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: test.info().outputPath("before.png") });
    await page.evaluate((selector) => {
      document.querySelector(selector)?.setAttribute("data-kept", "");
      const seen: string[] = [];
      Object.assign(window, { layoutMotions: seen });
      new MutationObserver(() => {
        const motion = document.documentElement.dataset.layoutMotion;
        if (motion !== undefined) {
          seen.push(motion);
        }
      }).observe(document.documentElement, { attributes: true });
    }, header);
    for (const index of [13, 14, 15]) {
      await page.locator(cellOf(index, "Col0")).click();
      await expect(
        page.locator(`${SIDE} [data-design="todo-pane-title"]`)
      ).toContainText(titleOf(index));
    }
    await page.screenshot({ path: test.info().outputPath("after.png") });
    await expect(page.locator(`${header}[data-kept]`)).toHaveCount(1);
    expect(
      await page.evaluate(
        () => (window as unknown as { layoutMotions: string[] }).layoutMotions
      )
    ).toEqual([]);
  });
});

test("create, Create more", async ({ page }) => {
  test.setTimeout(180_000);
  await openList(page);
  const dialog = page.getByRole("dialog", { name: "New item" });
  const title = dialog.getByRole("textbox", { name: "Item title" });
  await measure(
    page,
    "New item dialog opens",
    { kind: "shown", selector: '[role="dialog"]' },
    () => page.locator('[data-design="todo-new-item"]').click()
  );
  await title.fill("Created one");
  await measure(
    page,
    "create item → row shown",
    { kind: "text", selector: MAIN, text: "Created one" },
    () => dialog.getByRole("button", { name: "Create item" }).click()
  );
  await expect(dialog).toHaveCount(0);
  await page.locator('[data-design="todo-new-item"]').click();
  await dialog.getByRole("switch", { name: "Create more" }).click();
  await title.fill("Created two");
  await measure(
    page,
    "Create more → title cleared",
    { kind: "text", selector: MAIN, text: "Created two" },
    () => dialog.getByRole("button", { name: "Create item" }).click()
  );
  await expect(title).toHaveValue("");
  await page.keyboard.press("Escape");
});

test("views, filter, display, search", async ({ page }) => {
  test.setTimeout(180_000);
  await openList(page);
  await page.waitForTimeout(800);
  await measure(
    page,
    "switch to Completed view",
    {
      kind: "attr",
      selector: '[role="tab"][aria-selected="true"]:not(:first-child)',
      attr: "aria-selected",
    },
    () => page.getByRole("tab", { name: COMPLETED }).click()
  );
  await measure(
    page,
    "switch to All items view",
    { kind: "shown", selector: rowOf(5) },
    () => page.getByRole("tab", { name: ALL_ITEMS }).click()
  );
  await measure(
    page,
    "switch back to Open view",
    { kind: "gone", selector: rowOf(5) },
    () => page.getByRole("tab", { name: OPEN }).click()
  );

  await measure(
    page,
    "filter menu opens",
    { kind: "shown", selector: '[data-design$="filter-menu"]' },
    () => page.locator(MAIN).getByRole("button", { name: "Filter" }).click()
  );
  await page.getByRole("menuitem", { name: "Priority" }).click();
  await measure(
    page,
    "filter applies (Priority is empty)",
    { kind: "shown", selector: '[data-design="todo-chip"]' },
    () => page.getByRole("menuitem", { name: "is empty" }).click()
  );
  await measure(
    page,
    "filter removed",
    { kind: "gone", selector: '[data-design="todo-chip"]' },
    () => page.getByRole("button", { name: REMOVE_PRIORITY }).click()
  );

  await measure(
    page,
    "Display menu opens",
    { kind: "shown", selector: '[data-design="todo-display-menu"]' },
    () => page.getByRole("button", { name: "Display", exact: true }).click()
  );
  await measure(
    page,
    "switch to List layout",
    { kind: "gone", selector: '[data-design="todo-columns"]' },
    () => page.getByRole("button", { name: "List", exact: true }).click()
  );
  await page.getByRole("button", { name: GROUPING }).click();
  await measure(
    page,
    "group by Priority",
    { kind: "shown", selector: '[data-design="todo-group"]' },
    () => page.getByRole("menuitemcheckbox", { name: "Priority" }).click()
  );
  await page.getByRole("menuitemcheckbox", { name: "No grouping" }).click();
  await measure(
    page,
    "switch to Board layout",
    { kind: "shown", selector: '[data-design="board-lane"]' },
    () => page.getByRole("button", { name: "Board", exact: true }).click()
  );
  await page.keyboard.press("Escape");
  const high = '[data-design="board-lane"][aria-label="Doing"]';
  await page
    .locator('[data-design="board-card"]')
    .filter({ hasText: titleOf(1) })
    .hover();
  await page.mouse.down();
  const box = await page.locator(high).boundingBox();
  await page.mouse.move((box?.x ?? 0) + 40, (box?.y ?? 0) + 40, { steps: 8 });
  await measure(
    page,
    "drag card to another lane (board)",
    { kind: "text", selector: high, text: titleOf(1) },
    () => page.mouse.up()
  );
  await page.getByRole("button", { name: "Display", exact: true }).click();
  await measure(
    page,
    "switch back to Table layout",
    { kind: "shown", selector: '[data-design="todo-columns"]' },
    () => page.getByRole("button", { name: "Table", exact: true }).click()
  );
  await page.keyboard.press("Escape");

  await page
    .locator(MAIN)
    .getByRole("button", { name: SEARCH })
    .first()
    .click();
  await page.keyboard.type("Task 4");
  await measure(
    page,
    "search narrows rows",
    { kind: "count", selector: TITLES, count: 1 },
    () => page.keyboard.type("7")
  );
  await measure(
    page,
    "search cleared",
    { kind: "shown", selector: rowOf(1) },
    () => page.getByRole("button", { name: "Clear search" }).click()
  );
});

test("budget", () => {
  test.skip(
    process.env.E2E_WEB_MODE !== "production" ||
      process.env.LATENCY_AUDIT === "1",
    "timings only hold in a production build"
  );
  const slow = results.filter(
    ([label, timing]) =>
      timing.ms >= (OPENS.test(label) ? OPEN_BUDGET_MS : BUDGET_MS)
  );
  expect(
    slow.map(([label, timing]) => `${label}: ${Math.round(timing.ms)}ms`)
  ).toEqual([]);
});
