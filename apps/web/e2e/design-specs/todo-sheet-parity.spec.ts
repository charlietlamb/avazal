import { mkdirSync, writeFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  boardUrl,
  SHEET_BOARDS,
  type SheetBoard,
  THEMES,
  type Theme,
} from "../todo-sheet/boards";
import { captureSheet } from "../todo-sheet/capture-sheet";
import {
  compareSheet,
  readBoardSpec,
  tokensOf,
} from "../todo-sheet/compare-sheet";
import { compareSheetPixels } from "../todo-sheet/pixels-sheet";
import { SHEET_RESULTS_DIR, writeSheetReport } from "../todo-sheet/report";

const SETTLE_MS = 400;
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
  t5: '[data-design="todo-skeleton"]',
  t6: '[data-design="todo-empty"]',
};
const LOADED = '[data-design="todo-title"] button';

const prepare = async (page: Page, board: SheetBoard, theme: Theme) => {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.addInitScript((value) => {
    try {
      window.localStorage.setItem("theme", value);
    } catch {
      return;
    }
  }, theme);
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

test.describe("todo sheet parity", () => {
  test.afterAll(() => {
    writeSheetReport();
  });
  for (const board of SHEET_BOARDS) {
    for (const theme of THEMES) {
      const name = `${board.slug}-${theme}`;
      test(name, async ({ page }) => {
        const spec = readBoardSpec(name);
        await prepare(page, board, theme);
        const frame = page.locator("[data-todo-sheet-frame]");
        const capturePng = await frame.screenshot({
          animations: "disabled",
          caret: "hide",
        });
        const capture = await captureSheet(page, tokensOf(spec));
        const elements = compareSheet(spec, capture.elements, {
          ...capture.tokens,
        });
        const pixels = compareSheetPixels(
          name,
          capturePng,
          capture.panel,
          capture.textRects
        );
        mkdirSync(SHEET_RESULTS_DIR, { recursive: true });
        writeFileSync(`${SHEET_RESULTS_DIR}${name}.png`, capturePng);
        writeFileSync(`${SHEET_RESULTS_DIR}${name}.ref.png`, pixels.reference);
        writeFileSync(`${SHEET_RESULTS_DIR}${name}.diff.png`, pixels.diffPng);
        writeFileSync(
          `${SHEET_RESULTS_DIR}${name}.json`,
          `${JSON.stringify(
            {
              board: name,
              theme,
              dark: capture.dark,
              pixels: pixels.report,
              ...elements,
            },
            null,
            2
          )}\n`
        );
        expect.soft(capture.dark, "theme applied").toBe(theme === "dark");
        expect.soft(elements.boxMismatches, "box mismatches").toEqual([]);
        expect.soft(elements.styleMismatches, "style mismatches").toEqual([]);
      });
    }
  }
});
