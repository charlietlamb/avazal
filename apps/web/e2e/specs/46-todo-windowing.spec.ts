import { writeFile } from "node:fs/promises";
import {
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import { settle } from "../layout-shift";
import { recordRenders, takeRenders, totalRenders } from "../render-probe";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const ITEMS = 100;
const GROUPING = /^Grouping/;
const MAIN = '[data-pane-card="main"]';
const ROW = '[data-design="todo-row"]';
const TITLE = '[data-design="todo-title"] button[data-cell]';
const SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
  { id: "Col3", name: "Due date", type: "todo_due_date" },
  {
    id: "Col5",
    name: "Priority",
    type: "select",
    options: {
      format: "single_select",
      choices: ["High", "Medium", "Low"].map((label, index) => ({
        value: `opt${index + 1}`,
        label,
        color: "blue",
      })),
    },
  },
  { id: "Col7", name: "Context", type: "rich_text" },
];

let workspaceId = "";
let generalId = "";
let list: { readonly id: string; readonly itemIds: readonly string[] } = {
  id: "",
  itemIds: [],
};
const rowOf = (page: Page, index: number) =>
  tableOf(page).locator(`${ROW}[data-row="${list.itemIds[index]}"]`);
const cellOf = (page: Page, index: number, column = "Col0") =>
  rowOf(page, index).locator(`[data-cell="${list.itemIds[index]}:${column}"]`);
const tableOf = (page: Page) =>
  page.locator(`${MAIN} [data-design="todo-scroll"] table`);
const mountedCells = (page: Page) =>
  tableOf(page).evaluate((table) => ({
    width: table.getBoundingClientRect().width,
    scrollHeight: table.scrollHeight,
    shells: table.querySelectorAll("tr[data-row]").length,
    cells: table.querySelectorAll("tr[data-row] [data-cell]").length,
    expensiveCells: table.querySelectorAll(
      'tr[data-row] [data-cell]:not([data-design="todo-title"] [data-cell])'
    ).length,
    titles: table.querySelectorAll(
      '[data-design="todo-title"] button[data-cell]'
    ).length,
  }));
const revealRow = async (table: Locator, id: string) => {
  const row = table.locator(`tr[data-row="${id}"]`);
  await expect(async () => {
    if ((await row.count()) === 0) {
      await table.evaluate((node) => {
        const end = node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
        node.scrollTop = end ? 0 : node.scrollTop + node.clientHeight;
      });
    }
    expect(await row.count()).toBe(1);
  }).toPass({ intervals: [100] });
  await row.evaluate((node) => node.scrollIntoView({ block: "center" }));
};
const scrollTo = (page: Page, index: number) =>
  revealRow(tableOf(page), list.itemIds[index] ?? "");
const mountedRows = (page: Page) => page.locator(`${MAIN} ${ROW}`).count();
const scrollHeight = (page: Page) =>
  tableOf(page).evaluate((table) => table.scrollHeight);
const offscreen = (page: Page, index: number) =>
  rowOf(page, index).evaluate((row) => {
    const view = row.closest("table")?.getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    return (
      view !== undefined &&
      (bounds.bottom < view.top - 240 || bounds.top > view.bottom + 240)
    );
  });

const openList = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
  );
  await expect(cellOf(page, 0)).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  expect(await mountedRows(page)).toBeLessThan(ITEMS);
};

const captureThemes = async (page: Page, info: TestInfo, name: string) => {
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => {
      localStorage.setItem("theme", value);
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    }, theme);
    const path = info.outputPath(`${name}-${theme}.png`);
    await page.screenshot({ path, animations: "disabled" });
    await info.attach(`${name}-${theme}`, { path, contentType: "image/png" });
  }
};

test.use({ storageState: CHAT_STATE, viewport: { width: 1440, height: 1000 } });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs E2E_SLACK_PORT and the Slack fake"
  );
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 8 });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    {
      data: { mode: "all" },
    }
  );
  expect(imported.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: {
      readonly rows: readonly {
        readonly conversation: {
          readonly externalId: string;
          readonly id: string;
        };
      }[];
    } = await response.json();
    generalId =
      sidebar.rows.find(
        (entry) => entry.conversation.externalId === SLACK.general
      )?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  list = await slackControl("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: SCHEMA,
    items: Array.from({ length: ITEMS }, (_, index) => ({
      fields: {
        Col0: { text: `Window task ${String(index + 1).padStart(3, "0")}` },
        Col1: { checkbox: false },
        Col2: {
          user: index === 4 ? [] : [index % 2 === 0 ? SLACK.alice : SLACK.bob],
        },
        Col3: { date: ["2026-11-25"] },
        Col5: { select: [`opt${(index % 3) + 1}`] },
        Col7: { text: `Rollout context for task ${index + 1}` },
      },
      comments: [{ user: SLACK.bob, text: `Review window task ${index + 1}` }],
    })),
  });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test.beforeEach(async ({ page }) => {
  await recordRenders(page);
});

test("1440px item split captures render counts and isolates table focus", async ({
  page,
}, info) => {
  await openList(page);
  await settle(page);
  const beforeSplit = await mountedCells(page);
  await captureThemes(page, info, "before-split");
  await takeRenders(page);
  await cellOf(page, 1).click();
  const pane = page
    .locator('[data-pane-card]:not([data-pane-card="main"])')
    .getByRole("complementary", { name: "Item details" });
  await expect(pane).toBeVisible();
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    "Window task 002"
  );
  await expect(
    pane.getByText("Review window task 2", { exact: true })
  ).toBeVisible();
  await settle(page);
  const counts = await takeRenders(page);
  const afterSplit = await mountedCells(page);
  const metrics = info.outputPath("split-renders.json");
  await writeFile(
    metrics,
    JSON.stringify(
      {
        viewport: 1440,
        beforeSplit,
        afterSplit,
        total: totalRenders(counts),
        counts,
      },
      null,
      2
    )
  );
  await info.attach("split-renders", {
    path: metrics,
    contentType: "application/json",
  });
  await captureThemes(page, info, "item-split");
  await expect(cellOf(page, 1)).toBeFocused();
  await page.keyboard.press("j");
  await expect(cellOf(page, 2)).toBeFocused();
  await expect(pane.locator('[data-design="todo-pane-title"]')).toContainText(
    "Window task 003"
  );
  expect(afterSplit.width).toBeLessThan(beforeSplit.width);
  expect(afterSplit.shells).toBeLessThan(ITEMS);
  expect(afterSplit.titles).toBeLessThan(ITEMS);
  await expect(cellOf(page, 90)).toHaveCount(0);
});

test("windowing keeps the scroll height while deep rows mount and unmount", async ({
  page,
}, info) => {
  await openList(page);
  await expect(cellOf(page, 0, "Col2")).toBeVisible();
  await expect(cellOf(page, 90, "Col2")).toHaveCount(0);
  const height = await scrollHeight(page);
  await scrollTo(page, 90);
  await expect(cellOf(page, 90, "Col2")).toBeVisible();
  await expect(cellOf(page, 0, "Col2")).toHaveCount(0);
  expect(await mountedRows(page)).toBeLessThan(ITEMS);
  expect(Math.abs((await scrollHeight(page)) - height)).toBeLessThanOrEqual(1);
  await captureThemes(page, info, "deep-window");
  await scrollTo(page, 0);
  await expect(cellOf(page, 0, "Col2")).toBeVisible();
  await expect(cellOf(page, 90, "Col2")).toHaveCount(0);
  expect(Math.abs((await scrollHeight(page)) - height)).toBeLessThanOrEqual(1);
});

test("arrows and j/k reveal hidden rows and Tab/ShiftTab keep the same row", async ({
  page,
}) => {
  await openList(page);
  const liveIds = await page
    .locator(`${MAIN} ${ROW}:has(${TITLE})`)
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-row")));
  const boundary = list.itemIds.indexOf(liveIds.at(-1) ?? "");
  expect(boundary).toBeGreaterThan(0);
  expect(boundary).toBeLessThan(ITEMS - 2);
  await expect(cellOf(page, boundary + 1)).toHaveCount(0);
  await cellOf(page, boundary).focus();
  await scrollTo(page, 90);
  await expect(cellOf(page, boundary + 1)).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await expect(cellOf(page, boundary + 1)).toBeFocused();
  await scrollTo(page, 90);
  await expect(cellOf(page, boundary)).toHaveCount(0);
  await page.keyboard.press("ArrowUp");
  await expect(cellOf(page, boundary)).toBeFocused();
  await scrollTo(page, 90);
  await expect(cellOf(page, boundary + 1)).toHaveCount(0);
  await page.keyboard.press("j");
  await expect(cellOf(page, boundary + 1)).toBeFocused();
  await scrollTo(page, 90);
  await expect(cellOf(page, boundary)).toHaveCount(0);
  await page.keyboard.press("k");
  await expect(cellOf(page, boundary)).toBeFocused();
  await page.keyboard.press("r");
  const editor = rowOf(page, boundary).getByRole("textbox", {
    name: "Rename item",
  });
  await editor.fill("Boundary task renamed");
  await scrollTo(page, 90);
  await expect(cellOf(page, 90)).toBeVisible();
  expect(await offscreen(page, boundary)).toBe(true);
  await expect(editor).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cellOf(page, boundary, "Col2")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(cellOf(page, boundary)).toBeFocused();
  await expect(cellOf(page, boundary)).toHaveText("Boundary task renamed");
});

test("inline title editor retains its draft when scrolled beyond overscan", async ({
  page,
}, info) => {
  await openList(page);
  await cellOf(page, 3).focus();
  await page.keyboard.press("r");
  const editor = rowOf(page, 3).getByRole("textbox", { name: "Rename item" });
  await editor.fill("Draft survives windowing");
  await scrollTo(page, 90);
  await expect(cellOf(page, 90)).toBeVisible();
  expect(await offscreen(page, 3)).toBe(true);
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("Draft survives windowing");
  await scrollTo(page, 3);
  await captureThemes(page, info, "retained-inline-editor");
  await page.keyboard.press("Enter");
  await expect(cellOf(page, 3)).toHaveText("Draft survives windowing");
  await page.reload();
  await expect(cellOf(page, 3)).toHaveText("Draft survives windowing", {
    timeout: SYNC_TIMEOUT_MS,
  });
});

test("portaled assignee picker survives scrolling and saves to its original row", async ({
  page,
}, info) => {
  await openList(page);
  const assignee = cellOf(page, 4, "Col2");
  const before = await assignee.innerText();
  await assignee.click();
  const menu = page.getByRole("menu");
  const option = menu.getByRole("menuitemcheckbox", { checked: false }).first();
  await expect(option).toBeVisible();
  const selected = (
    await option.locator(".truncate").last().innerText()
  ).trim();
  await option.focus();
  expect(await menu.evaluate((node) => node.closest("table") === null)).toBe(
    true
  );
  await scrollTo(page, 90);
  await expect(cellOf(page, 90)).toBeVisible();
  expect(await offscreen(page, 4)).toBe(true);
  await expect(menu).toBeVisible();
  await expect(option).toBeFocused();
  await scrollTo(page, 4);
  await captureThemes(page, info, "retained-picker-open");
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await scrollTo(page, 4);
  await expect(assignee).not.toHaveText(before);
  await expect(assignee).toContainText(selected);
  await captureThemes(page, info, "retained-picker-saved");
  await page.reload();
  await expect(assignee).toContainText(selected, { timeout: SYNC_TIMEOUT_MS });
});

test("grouped List layout keeps geometry while windowing", async ({
  page,
}, info) => {
  await openList(page);
  await page.getByRole("button", { name: "Display", exact: true }).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByRole("button", { name: GROUPING }).click();
  await page
    .getByRole("menuitemcheckbox", { name: "Priority", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(tableOf(page).locator('[data-design="todo-group"]')).toHaveCount(
    3
  );
  const height = await scrollHeight(page);
  await scrollTo(page, 90);
  await expect(cellOf(page, 90)).toBeVisible();
  expect(Math.abs((await scrollHeight(page)) - height)).toBeLessThanOrEqual(1);
  await captureThemes(page, info, "grouped-list");
});

test("message jump from Item details restores its table's deep scroll position", async ({
  page,
}, info) => {
  const posted = await slackControl<{ channel: string; ts: string }>("/post", {
    channel: SLACK.general,
    text: "Deep window restoration reference",
    user: SLACK.alice,
  });
  const seeded = await slackControl<{ id: string; itemIds: string[] }>(
    "/list",
    {
      title: "Scroll restoration",
      user: SLACK.bob,
      schema: [
        { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
        { id: "Col4", name: "Message", type: "message" },
      ],
      items: Array.from({ length: ITEMS }, (_, index) => ({
        fields: {
          Col0: { text: `Return task ${String(index + 1).padStart(3, "0")}` },
          Col4: {
            message: [
              {
                value: `https://fake.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`,
              },
            ],
          },
        },
      })),
    }
  );
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${seeded.id}`
  );
  const deepId = seeded.itemIds[80] ?? "";
  const row = tableOf(page).locator(`tr[data-row="${deepId}"]`);
  await expect(
    tableOf(page).locator(`tr[data-row="${seeded.itemIds[0]}"]`)
  ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await revealRow(tableOf(page), deepId);
  await row.locator('[data-design="todo-title"] button[data-cell]').click();
  const pane = page.locator('[data-pane-card]:not([data-pane-card="main"])');
  await expect(
    pane.getByRole("complementary", { name: "Item details" })
  ).toBeVisible();
  await settle(page);
  const scrollTop = await tableOf(page).evaluate((table) => table.scrollTop);
  expect(scrollTop).toBeGreaterThan(2000);
  const actions = pane.getByRole("button", { name: "Item actions" });
  await actions.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await captureThemes(page, info, "cold-item-actions");
  await page.getByRole("menuitem", { name: "Go to message" }).click();
  await pane
    .getByRole("button", { name: "Back to Scroll restoration" })
    .click();
  const returned = pane.locator('[data-design="todo-scroll"] table');
  await expect(
    returned.locator(`[data-cell="${seeded.itemIds[80]}:Col0"]`)
  ).toBeFocused();
  await expect
    .poll(() => returned.evaluate((table) => table.scrollTop))
    .toBe(scrollTop);
});

test("a new item at the end of a long list scrolls into view and paints at once", async ({
  page,
}, info) => {
  await openList(page);
  await page.locator('[data-design="todo-new-item"]').click();
  const dialog = page.getByRole("dialog", { name: "New item" });
  await dialog
    .getByRole("textbox", { name: "Item title" })
    .fill("Window task created last");
  await dialog.getByRole("button", { name: "Create item" }).click();
  await expect(
    tableOf(page).locator(ROW).filter({ hasText: "Window task created last" })
  ).toBeInViewport({ timeout: 2000 });
  await expect(dialog).toHaveCount(0);
  await settle(page);
  await captureThemes(page, info, "created-row");
});
