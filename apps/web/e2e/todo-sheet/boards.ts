import type { Page } from "@playwright/test";

export type Theme = "dark" | "light";

export interface SheetBoard {
  readonly act?: (page: Page) => Promise<void>;
  readonly board: string;
  readonly item?: string;
  readonly slug: string;
}

const FILE = "F0TODOSHEET";
const ROW = '[data-design="todo-row"]';
const SCROLLER = '[data-design="todo-body"] .overflow-y-auto';

const rowAt = (page: Page, index: number) => page.locator(ROW).nth(index);

const park = (page: Page) => page.mouse.move(2, 2);

export const SHEET_BOARDS: readonly SheetBoard[] = [
  {
    slug: "t1-default",
    board: "t1",
    act: (page) => rowAt(page, 3).hover({ position: { x: 400, y: 16 } }),
  },
  { slug: "t2-selected", board: "t2", item: "Rec001", act: park },
  {
    slug: "t3-editing",
    board: "t3",
    act: async (page) => {
      await rowAt(page, 4).hover();
      await rowAt(page, 4).getByRole("button", { name: "Rename" }).click();
      await page.keyboard.type(
        " on Oct 31, Stripe shows the subscription as active"
      );
      await park(page);
    },
  },
  { slug: "t4-grouped", board: "t4", act: park },
  { slug: "t5-loading", board: "t5", act: park },
  { slug: "t6-empty", board: "t6", act: park },
  {
    slug: "t8-completed",
    board: "t8",
    item: "Rec101",
    act: async (page) => {
      await page.locator(SCROLLER).evaluate((node) => {
        node.scrollTop = 256;
      });
      await park(page);
    },
  },
  {
    slug: "t9-just-done",
    board: "t9",
    act: async (page) => {
      await rowAt(page, 3).getByRole("button", { name: "Mark done" }).click();
      await park(page);
      await page.getByText("Moved to Completed").waitFor();
    },
  },
  { slug: "t10-all-done", board: "t10", act: park },
  {
    slug: "t11-search",
    board: "t11",
    act: async (page) => {
      await page.getByRole("textbox", { name: "Search Todo" }).fill("invoice");
      await park(page);
    },
  },
];

export const boardUrl = (board: SheetBoard) =>
  `/dev/todo-sheet?board=${board.board}${board.item === undefined ? "" : `&item=${FILE}:${board.item}`}`;

export const THEMES: readonly Theme[] = ["dark", "light"];
