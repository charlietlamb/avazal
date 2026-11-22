import type { Page } from "@playwright/test";
import { pickDay } from "./pick-day";

type Theme = "dark" | "light";

type BoardCheck = "pixels" | "visual";

export interface SheetBoard {
  readonly act?: (page: Page) => Promise<void>;
  readonly board: string;
  readonly check: BoardCheck;
  readonly item?: number;
  readonly reference: string;
  readonly theme: Theme;
  readonly width: number;
}

const FILE = "F0TODOSHEET";
const ROW = '[data-design="todo-row"]';
const WIDE = 1176;
const NARROW = 760;

const rowAt = (page: Page, index: number) => page.locator(ROW).nth(index);

const park = (page: Page) => page.mouse.move(2, 2);

const cellOf = (page: Page, index: number, lane: string) =>
  rowAt(page, index).locator(`[data-design="todo-${lane}"]`).first();

const hover = (index: number) => (page: Page) =>
  rowAt(page, index).hover({ position: { x: 400, y: 16 } });

const rename = (index: number, typed?: string) => async (page: Page) => {
  await rowAt(page, index).hover();
  await rowAt(page, index).getByRole("button", { name: "Rename" }).click();
  if (typed !== undefined) {
    await page.keyboard.press("ControlOrMeta+A");
    await (typed === ""
      ? page.keyboard.press("Backspace")
      : page.keyboard.type(typed));
  }
  await park(page);
};

const openCell = (index: number, lane: string) => async (page: Page) => {
  await cellOf(page, index, lane).click();
  await park(page);
};

const rowMenu = (index: number) => async (page: Page) => {
  await rowAt(page, index).hover();
  await rowAt(page, index)
    .getByRole("button", { name: "Item actions" })
    .click();
};

const toast = (text: string) => (page: Page) =>
  page.getByText(text).first().waitFor();

const OPEN_INDEX = { 1: 0, 2: 1, 3: 2, 5: 3, 6: 4, 7: 5, 8: 6, 10: 7 } as const;

const ACTS: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  "01-views-open": hover(OPEN_INDEX[6]),
  "12-data-long-list-scrolled": async (page) => {
    await page.locator('[data-design="todo-scroll"] table').evaluate((node) => {
      node.scrollTop = 96;
    });
    await park(page);
  },
  "14-tools-search": async (page) => {
    await page.getByRole("button", { name: "Search Todo" }).click();
    await page.keyboard.type("contracts");
    await park(page);
  },
  "16-tools-add-filter-menu": (page) =>
    page.getByRole("button", { name: "Filter" }).click(),
  "19-tools-column-menu": (page) =>
    page.getByRole("button", { name: "Priority field" }).click(),
  "20-tools-hidden-fields": (page) =>
    page.getByRole("button", { name: "Display", exact: true }).click(),
  "21-editing-rename": rename(OPEN_INDEX[3]),
  "22-editing-rename-a-long-title": rename(OPEN_INDEX[7]),
  "23-editing-rename-cleared": rename(OPEN_INDEX[5], ""),
  "24-editing-context": openCell(OPEN_INDEX[3], "cell"),
  "25-editing-assignee-picker": openCell(OPEN_INDEX[3], "assignee"),
  "26-editing-due-date-picker": openCell(OPEN_INDEX[3], "due"),
  "27-editing-priority-picker": openCell(OPEN_INDEX[3], "priority"),
  "28-editing-add-a-message-link": openCell(OPEN_INDEX[1], "message"),
  "29-editing-link-not-valid": async (page) => {
    await openCell(OPEN_INDEX[1], "message")(page);
    await page.keyboard.type("notion.so/acme");
    await page.keyboard.press("Enter");
    await toast("That isn't a Slack message link")(page);
  },
  "30-editing-new-item": async (page) => {
    await page.locator('[data-design="todo-new-row"]').click();
    await page.keyboard.type("Follow up with Readymag");
    await park(page);
  },
  "31-editing-keyboard-focus": async (page) => {
    await rowAt(page, OPEN_INDEX[3])
      .locator('[data-design="todo-title"] button[data-cell]')
      .focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await park(page);
  },
  "32-editing-save-failed": async (page) => {
    await openCell(OPEN_INDEX[3], "due")(page);
    await pickDay(page);
    await toast("Couldn't save Due date")(page);
    await park(page);
  },
  "33-editing-read-only-list": hover(OPEN_INDEX[6]),
  "34-done-just-completed": async (page) => {
    await rowAt(page, OPEN_INDEX[5])
      .getByRole("button", { name: "Mark done" })
      .click();
    await park(page);
    await toast("Moved to Completed")(page);
  },
  "35-done-reopened": async (page) => {
    await rowAt(page, 0).getByRole("button", { name: "Mark not done" }).click();
    await park(page);
    await toast("Back in Todo")(page);
  },
  "36-done-done-row-menu": rowMenu(3),
  "37-links-row-menu": rowMenu(OPEN_INDEX[6]),
  "38-links-row-menu-no-message": rowMenu(OPEN_INDEX[5]),
  "39-links-link-copied": async (page) => {
    await rowMenu(OPEN_INDEX[6])(page);
    await page.getByRole("menuitem", { name: "Copy Avazal link" }).click();
    await park(page);
    await toast("Avazal link copied")(page);
  },
  "40-links-message-hover": async (page) => {
    await rowAt(page, OPEN_INDEX[6]).hover();
    await cellOf(page, OPEN_INDEX[6], "message").locator("button").hover();
  },
  "41-links-several-messages": (page) =>
    page.getByRole("button", { name: "3 messages" }).click(),
  "42-links-message-not-available": async (page) => {
    await cellOf(page, OPEN_INDEX[1], "message").locator("button").click();
    await park(page);
    await toast("That message isn't available")(page);
  },
  "45-pane-rename-in-the-pane": async (page) => {
    await page.locator('[data-design="todo-pane-title"] button').last().click();
    await park(page);
  },
  "48-pane-pane-menu": (page) =>
    page
      .locator('[data-design="todo-pane-header"]')
      .getByRole("button", { name: "Item actions" })
      .click(),
};

const ITEMS: Readonly<Record<string, number>> = {
  "05-views-item-open": 3,
  "43-pane-done-item": 4,
  "44-pane-empty-item": 3,
  "45-pane-rename-in-the-pane": 3,
  "46-pane-comments-loading": 3,
  "47-pane-comments-in-slack-only": 3,
  "48-pane-pane-menu": 3,
};

const NARROW_BOARDS: ReadonlySet<string> = new Set([
  "13-data-narrow-window",
  "20-tools-hidden-fields",
]);

const LIGHT: Readonly<Record<string, string>> = {
  "light-open": "01-views-open",
  "light-item-open": "05-views-item-open",
  "light-rename": "21-editing-rename",
  "light-assignee-picker": "25-editing-assignee-picker",
  "light-empty-list": "07-data-empty-list",
  "light-just-completed": "34-done-just-completed",
};

const NUMBERED = [
  "01-views-open",
  "02-views-all-items-done-in-place",
  "03-views-completed",
  "04-views-custom-slack-view",
  "05-views-item-open",
  "06-data-loading",
  "07-data-empty-list",
  "08-data-all-done",
  "09-data-no-match",
  "10-data-couldn-t-load",
  "11-data-no-access",
  "12-data-long-list-scrolled",
  "13-data-narrow-window",
  "14-tools-search",
  "15-tools-filter-applied",
  "16-tools-add-filter-menu",
  "17-tools-sorted-by-due-date",
  "18-tools-grouped-by-priority",
  "19-tools-column-menu",
  "20-tools-hidden-fields",
  "21-editing-rename",
  "22-editing-rename-a-long-title",
  "23-editing-rename-cleared",
  "24-editing-context",
  "25-editing-assignee-picker",
  "26-editing-due-date-picker",
  "27-editing-priority-picker",
  "28-editing-add-a-message-link",
  "29-editing-link-not-valid",
  "30-editing-new-item",
  "31-editing-keyboard-focus",
  "32-editing-save-failed",
  "33-editing-read-only-list",
  "34-done-just-completed",
  "35-done-reopened",
  "36-done-done-row-menu",
  "37-links-row-menu",
  "38-links-row-menu-no-message",
  "39-links-link-copied",
  "40-links-message-hover",
  "41-links-several-messages",
  "42-links-message-not-available",
  "43-pane-done-item",
  "44-pane-empty-item",
  "45-pane-rename-in-the-pane",
  "46-pane-comments-loading",
  "47-pane-comments-in-slack-only",
  "48-pane-pane-menu",
] as const;

const boardOf = (
  reference: string,
  board: string,
  theme: Theme,
  check: BoardCheck = "pixels"
): SheetBoard => ({
  board,
  check,
  reference,
  theme,
  width: NARROW_BOARDS.has(board) ? NARROW : WIDE,
  ...(ACTS[board] === undefined ? {} : { act: ACTS[board] }),
  ...(ITEMS[board] === undefined ? {} : { item: ITEMS[board] }),
});

/* Each numbered board is drawn dark; the six light boards and cell values come in both themes. */
export const SHEET_BOARDS: readonly SheetBoard[] = [
  ...NUMBERED.map((board) => boardOf(board, board, "dark")),
  ...Object.entries(LIGHT).map(([reference, board]) =>
    boardOf(reference, board, "light")
  ),
  boardOf("cell-values", "cell-values", "dark", "visual"),
  boardOf("cell-values-light", "cell-values", "light", "visual"),
];

export const boardUrl = (board: SheetBoard) =>
  `/dev/todo-sheet?board=${board.board}${board.item === undefined ? "" : `&item=${FILE}:Rec${String(board.item).padStart(3, "0")}`}`;
