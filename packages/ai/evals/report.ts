import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Clock, Effect } from "effect";
import type { Bar } from "./classify-scorecard";

const REPORTS_DIR = join(import.meta.dir, "reports");

export const barTable = (bars: readonly Bar[]) =>
  [
    "| Bar | Target | Value | Pass |",
    "|---|---|---|---|",
    ...bars.map(
      (bar) =>
        `| ${bar.name} | ${bar.target} | ${bar.value} | ${bar.pass ? "yes" : "NO"} |`
    ),
  ].join("\n");

export const printBars = (title: string, bars: readonly Bar[]) =>
  Effect.sync(() => {
    process.stdout.write(`\n${title}\n`);
    for (const bar of bars) {
      process.stdout.write(
        `  ${bar.pass ? "PASS" : "FAIL"}  ${bar.name}: ${bar.value} (target ${bar.target})\n`
      );
    }
  });

export const writeReport = (suite: string, markdown: string) =>
  Effect.gen(function* () {
    const today = new Date(yield* Clock.currentTimeMillis)
      .toISOString()
      .slice(0, 10);
    const path = join(REPORTS_DIR, `${today}-${suite}.md`);
    yield* Effect.promise(() => mkdir(REPORTS_DIR, { recursive: true }));
    yield* Effect.promise(() => writeFile(path, markdown));
    process.stdout.write(`\nreport: ${path}\n`);
    return path;
  });
