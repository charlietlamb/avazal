import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { PixelReport } from "../design/compare";
import type { Mismatch } from "./layout-checks";

export const SHEET_RESULTS_DIR = new URL(
  "../../test-results/todo-sheet/",
  import.meta.url
).pathname;

interface BoardResult {
  readonly board: string;
  readonly check: string;
  readonly checks: number;
  readonly mismatches: readonly Mismatch[];
  readonly pixels: PixelReport;
}

const percent = (ratio: number) => `${(ratio * 100).toFixed(2)}%`;

const row = (result: BoardResult) =>
  `| ${result.board} | ${result.check} | ${result.checks - result.mismatches.length}/${result.checks} | ${result.pixels.outsideDiff} (${percent(result.pixels.outsideRatio)}) | ${result.pixels.insideDiff} (${percent(result.pixels.insideRatio)}) |`;

const detail = (result: BoardResult) =>
  result.mismatches
    .map(
      (miss) =>
        `- ${result.board} \`${miss.key}\` ${miss.property}: expected ${miss.expected}, got ${miss.actual}`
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
    "| Board | Check | Layout checks | Pixels differing outside text | Pixels differing inside text |",
    "|---|---|---|---|---|",
    ...results.map(row),
    "",
    misses.length === 0 ? "No layout mismatches." : misses.join("\n"),
    "",
  ].join("\n");
  writeFileSync(`${SHEET_RESULTS_DIR}report.md`, body);
};
