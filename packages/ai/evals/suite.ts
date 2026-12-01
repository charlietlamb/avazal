import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Config, Effect, Schema } from "effect";
import { printBars, writeReport } from "./report";

export interface Bar {
  readonly name: string;
  readonly pass: boolean;
  readonly target: string;
  readonly value: string;
}

interface SuiteScore {
  readonly bars: readonly Bar[];
  readonly report: string;
}

export interface EvalSuite<Case, Result, E = never, R = never> {
  readonly cases: Effect.Effect<readonly Case[], E, R>;
  readonly concurrency: number;
  readonly gate: (bars: readonly Bar[]) => boolean;
  readonly idOf: (testCase: Case) => string;
  readonly name: string;
  readonly run: (testCase: Case) => Effect.Effect<Result, E, R>;
  readonly score: (results: readonly Result[]) => SuiteScore;
  readonly title: string;
}

export const everyBarPasses = (bars: readonly Bar[]) =>
  bars.every((bar) => bar.pass);

export const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

export const ratio = (hits: number, total: number) =>
  total === 0 ? 1 : hits / total;

const Z_95 = 1.96;

export const wilson = (hits: number, total: number) => {
  if (total === 0) {
    return { low: 0, high: 1 };
  }
  const p = hits / total;
  const spread = (Z_95 * Z_95) / total;
  const centre = p + spread / 2;
  const margin = Z_95 * Math.sqrt((p * (1 - p)) / total + spread / (4 * total));
  return {
    low: (centre - margin) / (1 + spread),
    high: (centre + margin) / (1 + spread),
  };
};

export const quantile = (values: readonly number[], q: number) => {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
};

const selectedIds = Config.array(Config.string(), "EVAL_CASES").pipe(
  Config.withDefault([])
);

export const runSuite = <Case, Result, E, R>(
  suite: EvalSuite<Case, Result, E, R>
) =>
  Effect.gen(function* () {
    const only: readonly string[] = yield* selectedIds;
    const cases = (yield* suite.cases).filter(
      (testCase) => only.length === 0 || only.includes(suite.idOf(testCase))
    );
    const results = yield* Effect.forEach(cases, suite.run, {
      concurrency: suite.concurrency,
    });
    const scored = suite.score(results);
    yield* printBars(suite.title, scored.bars);
    yield* writeReport(suite.name, scored.report);
    return suite.gate(scored.bars);
  }).pipe(
    Effect.withSpan("EvalSuite.run", { attributes: { suite: suite.name } })
  );

export const readCases = <A, I>(
  schema: Schema.Schema<A, I>,
  ...path: readonly string[]
) =>
  Effect.promise(() => readFile(join(import.meta.dir, ...path), "utf8")).pipe(
    Effect.flatMap(Schema.decodeUnknown(Schema.parseJson(schema))),
    Effect.orDie
  );

export const readCaseFiles = <A, I>(
  schema: Schema.Schema<readonly A[], I>,
  directory: string,
  files: readonly string[]
) =>
  Effect.forEach(files, (file) => readCases(schema, directory, file)).pipe(
    Effect.map((found) => found.flat())
  );

export const defineSuite = <Case, Result, E, R>(
  suite: EvalSuite<Case, Result, E, R>
) => suite;
