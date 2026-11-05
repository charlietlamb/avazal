import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { PixelReport } from "../design/compare";
import type { Mismatch } from "./compare-sheet";

export const SHEET_RESULTS_DIR = new URL(
  "../../test-results/todo-sheet/",
  import.meta.url
).pathname;

interface BoardResult {
  readonly board: string;
  readonly boxes: number;
  readonly boxMismatches: readonly Mismatch[];
  readonly pixels: PixelReport;
  readonly styleChecks: number;
  readonly styleMismatches: readonly Mismatch[];
}

const percent = (ratio: number) => `${(ratio * 100).toFixed(2)}%`;

const row = (result: BoardResult) =>
  `| ${result.board} | ${result.boxes - result.boxMismatches.length}/${result.boxes} | ${result.styleChecks - result.styleMismatches.length}/${result.styleChecks} | ${result.pixels.outsideDiff} (${percent(result.pixels.outsideRatio)}) | ${result.pixels.insideDiff} (${percent(result.pixels.insideRatio)}) |`;

const detail = (result: BoardResult) =>
  [...result.boxMismatches, ...result.styleMismatches]
    .map(
      (miss) =>
        `- ${result.board} \`${miss.key}#${miss.index}\` ${miss.property}: expected ${miss.expected}, got ${miss.actual}`
    )
    .join("\n");

export const writeSheetReport = () => {
  if (!existsSync(SHEET_RESULTS_DIR)) {
    return;
  }
  const results = readdirSync(SHEET_RESULTS_DIR)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map(
      (file) =>
        JSON.parse(
          readFileSync(`${SHEET_RESULTS_DIR}${file}`, "utf8")
        ) as BoardResult
    );
  const misses = results.map(detail).filter((text) => text !== "");
  const body = [
    "| Board | Boxes within 1px | Styles equal | Pixels differing outside text | Pixels differing inside text |",
    "|---|---|---|---|---|",
    ...results.map(row),
    "",
    misses.length === 0 ? "No box or style mismatches." : misses.join("\n"),
    "",
  ].join("\n");
  writeFileSync(`${SHEET_RESULTS_DIR}report.md`, body);
};
