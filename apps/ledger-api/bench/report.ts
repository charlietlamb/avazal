import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { Effect } from "effect";
import type { Measured } from "./measure";

const ms = (value: number) => value.toFixed(1);
const mark = (ok: boolean | null) => {
  if (ok === null) {
    return "";
  }
  return ok ? "ok" : "MISS";
};

const row = (cells: readonly string[], widths: readonly number[]) =>
  cells
    .map((cell, index) =>
      index === 0
        ? cell.padEnd(widths[index] ?? 0)
        : cell.padStart(widths[index] ?? 0)
    )
    .join("  ");

const table = (results: readonly Measured[]) => {
  const header = [
    "read",
    "p50 ms",
    "p95 ms",
    "p99 ms",
    "sql",
    "db ms",
    "target",
    "",
    "tokens",
    "budget",
    "",
  ];
  const rows = results.map((result) => [
    result.name,
    ms(result.p50),
    ms(result.p95),
    ms(result.p99),
    result.queries === null ? "—" : String(result.queries),
    result.dbMs === null ? "—" : ms(result.dbMs),
    result.targetMs === null ? "—" : `< ${result.targetMs}`,
    mark(result.latencyOk),
    String(result.tokens),
    result.tokenBudget === null ? "—" : `≤ ${result.tokenBudget}`,
    mark(result.tokensOk),
  ]);
  const widths = header.map((_, column) =>
    Math.max(...[header, ...rows].map((cells) => (cells[column] ?? "").length))
  );
  return [header, ...rows].map((cells) => row(cells, widths)).join("\n");
};

const misses = (results: readonly Measured[]) =>
  results.filter(
    (result) => result.latencyOk === false || result.tokensOk === false
  );

const writeReport = (path: string, report: object) =>
  Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
  });

export const finish = (
  out: string,
  meta: object,
  results: readonly Measured[]
) =>
  Effect.gen(function* () {
    yield* writeReport(out, { ...meta, results });
    const missed = misses(results).map(({ name }) => name);
    console.log(table(results));
    console.log(
      missed.length === 0
        ? `every budget met, report in ${out}`
        : `missed: ${missed.join(", ")}; report in ${out}`
    );
    return missed.length === 0 ? 0 : 1;
  });
