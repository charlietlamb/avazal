import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { boardUrl, SHEET_BOARDS, type SheetBoard } from "../todo-sheet/boards";
import { captureSheet } from "../todo-sheet/capture-sheet";
import { checkLayout } from "../todo-sheet/layout-checks";
import { compareSheetPixels } from "../todo-sheet/pixels-sheet";
import { SHEET_RESULTS_DIR, writeSheetReport } from "../todo-sheet/report";

const SETTLE_MS = 400;
const FRAME_HEIGHT = 586;
const PANE_WIDTH = 380;
const FREEZE = `
*, *::before, *::after {
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  transition-duration: 0s !important;
  transition-delay: 0s !important;
  scrollbar-width: none !important;
  caret-color: transparent !important;
}
`;
const READY: Readonly<Record<string, string>> = {
  "06-data-loading": '[data-design="todo-skeleton"]',
  "07-data-empty-list": '[data-design="todo-empty"]',
  "08-data-all-done": '[data-design="todo-nothing-open"]',
  "09-data-no-match": '[data-design="todo-empty"]',
  "10-data-couldn-t-load": '[data-design="todo-empty"]',
  "11-data-no-access": '[data-design="todo-empty"]',
};
const LOADED = '[data-design="todo-title"] button';
const NO_ACCESS = "11-data-no-access";
const STATIC_ROWS: ReadonlySet<string> = new Set([
  "01-views-open",
  "02-views-all-items-done-in-place",
  "03-views-completed",
  "04-views-custom-slack-view",
  "13-data-narrow-window",
  "15-tools-filter-applied",
  "17-tools-sorted-by-due-date",
  "34-done-just-completed",
  "37-links-row-menu",
]);

const prepare = async (page: Page, board: SheetBoard) => {
  await page.emulateMedia({
    colorScheme: board.theme,
    reducedMotion: "reduce",
  });
  await page.addInitScript((value) => {
    try {
      window.localStorage.setItem("theme", value);
    } catch {
      return;
    }
  }, board.theme);
  await page.goto(boardUrl(board), { waitUntil: "networkidle" });
  await page.waitForSelector(READY[board.board] ?? LOADED, {
    timeout: 90_000,
  });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.addStyleTag({ content: FREEZE });
  await page.waitForTimeout(SETTLE_MS);
  await board.act?.(page);
  await page.waitForTimeout(SETTLE_MS);
};

test.describe("todo sheet v2 parity", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });
  test.afterAll(() => {
    writeSheetReport();
  });
  for (const board of SHEET_BOARDS) {
    const name = board.reference;
    test(name, async ({ page }) => {
      await prepare(page, board);
      const frame = page.locator("[data-todo-sheet-frame]");
      const capturePng = await frame.screenshot({
        animations: "disabled",
        caret: "hide",
      });
      const capture = await captureSheet(page, []);
      const mainWidth =
        board.item === undefined ? board.width : board.width - PANE_WIDTH;
      const layout = checkLayout(capture.elements, mainWidth, {
        rows: STATIC_ROWS.has(board.board),
        toolbar: board.board !== NO_ACCESS,
      });
      const pixels = compareSheetPixels({
        capture: capturePng,
        height: FRAME_HEIGHT,
        panel: capture.panel,
        reference: board.reference,
        textRects: capture.textRects,
        width: board.width,
      });
      mkdirSync(SHEET_RESULTS_DIR, { recursive: true });
      writeFileSync(`${SHEET_RESULTS_DIR}${name}.png`, capturePng);
      writeFileSync(`${SHEET_RESULTS_DIR}${name}.ref.png`, pixels.reference);
      writeFileSync(`${SHEET_RESULTS_DIR}${name}.diff.png`, pixels.diffPng);
      writeFileSync(
        `${SHEET_RESULTS_DIR}${name}.json`,
        `${JSON.stringify(
          {
            board: name,
            check: board.check,
            dark: capture.dark,
            pixels: pixels.report,
            ...layout,
          },
          null,
          2
        )}\n`
      );
      expect.soft(capture.dark, "theme applied").toBe(board.theme === "dark");
      expect.soft(layout.mismatches, "layout mismatches").toEqual([]);
    });
  }
});
