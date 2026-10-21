import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Artboard } from "./artboards";
import type { BoxMismatch, PixelReport, StyleMismatch } from "./compare";

type ArtboardStatus = "pass" | "fail" | "skipped" | "error";

export interface ArtboardResult {
  readonly boxMismatches: readonly BoxMismatch[];
  readonly dark: boolean;
  readonly extra: readonly { readonly key: string; readonly index: number }[];
  readonly name: string;
  readonly pixels: PixelReport | null;
  readonly reason?: string;
  readonly slug: string;
  readonly status: ArtboardStatus;
  readonly styleMismatches: readonly StyleMismatch[];
  readonly url: string;
}

export const RESULTS_DIR = new URL(
  "../../test-results/design/",
  import.meta.url
).pathname;
export const PER_ARTBOARD_DIR = `${RESULTS_DIR}artboards/`;
const RESULTS_PATH = `${RESULTS_DIR}results.json`;

const readCaptured = (): Map<string, ArtboardResult> => {
  if (!existsSync(PER_ARTBOARD_DIR)) {
    return new Map();
  }
  return new Map(
    readdirSync(PER_ARTBOARD_DIR)
      .filter((file) => file.endsWith(".json"))
      .map((file) => {
        const result = JSON.parse(
          readFileSync(`${PER_ARTBOARD_DIR}${file}`, "utf8")
        ) as ArtboardResult;
        return [result.slug, result] as const;
      })
  );
};

const placeholder = (board: Artboard): ArtboardResult => ({
  slug: board.slug,
  name: board.name,
  url: board.url,
  status: board.skipped ? "skipped" : "error",
  reason: board.skipped ? board.reason : "Not captured in this run",
  dark: false,
  pixels: null,
  boxMismatches: [],
  styleMismatches: [],
  extra: [],
});

export const collectResults = (
  boards: readonly Artboard[]
): ArtboardResult[] => {
  const captured = readCaptured();
  const results = boards.map(
    (board) => captured.get(board.slug) ?? placeholder(board)
  );
  writeFileSync(RESULTS_PATH, `${JSON.stringify(results, null, 2)}\n`);
  return results;
};
