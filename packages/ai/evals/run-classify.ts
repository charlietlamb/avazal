import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";
import { classifyFacts } from "../src/services/classify-facts";
import { JevLive, jevCostUsd } from "../src/services/jev";
import type { ClassifyCase } from "./classify-case";
import {
  type Bar,
  type CaseResult,
  quantile,
  scoreClassification,
} from "./classify-scorecard";
import { loadClassifyCases } from "./load-cases";
import { barTable, printBars, writeReport } from "./report";

const CONCURRENCY = 6;
const P95_BUDGET_MS = 2000;
const COST_BUDGET_PER_THOUSAND_USD = 0.1;

const runCase = (testCase: ClassifyCase) =>
  Effect.gen(function* () {
    const started = yield* Clock.currentTimeMillis;
    const outcome = yield* classifyFacts(testCase.input, {
      override: testCase.override ?? null,
    });
    const finished = yield* Clock.currentTimeMillis;
    return {
      case: testCase,
      tab: outcome.classification.tab,
      source: outcome.classification.source,
      fromPerson: outcome.classification.fromPerson,
      needsReply: outcome.classification.needsReply,
      latencyMs: finished - started,
      costUsd: outcome.usage === null ? 0 : jevCostUsd(outcome.usage),
    } satisfies CaseResult;
  });

const perfBars = (results: readonly CaseResult[]): readonly Bar[] => {
  const jevResults = results.filter((r) => r.source === "jev");
  const p95 = quantile(
    jevResults.map((r) => r.latencyMs),
    0.95
  );
  const perThousand =
    (results.reduce((sum, r) => sum + r.costUsd, 0) / results.length) * 1000;
  return [
    {
      name: "Jev latency p95 (cases that called Jev)",
      target: `< ${P95_BUDGET_MS} ms`,
      value: `${p95} ms over ${jevResults.length} calls (p50 ${quantile(
        jevResults.map((r) => r.latencyMs),
        0.5
      )} ms)`,
      pass: p95 < P95_BUDGET_MS,
    },
    {
      name: "Cost per 1,000 emails",
      target: `< $${COST_BUDGET_PER_THOUSAND_USD.toFixed(2)}`,
      value: `$${perThousand.toFixed(4)}`,
      pass: perThousand < COST_BUDGET_PER_THOUSAND_USD,
    },
  ];
};

const formatScore = (value: number | null) =>
  value === null ? "-" : value.toFixed(2);

const missTable = (misses: readonly CaseResult[]) =>
  misses.length === 0
    ? "None."
    : [
        "| Case | Expected | Got | Source | from_person | needs_reply |",
        "|---|---|---|---|---|---|",
        ...misses.map(
          (r) =>
            `| ${r.case.id} | ${r.case.expected.tab} | ${r.tab} | ${r.source} | ${formatScore(r.fromPerson)} | ${formatScore(r.needsReply)} |`
        ),
      ].join("\n");

const program = Effect.gen(function* () {
  const cases = yield* loadClassifyCases;
  const results = yield* Effect.forEach(cases, runCase, {
    concurrency: CONCURRENCY,
  });
  const scorecard = scoreClassification(results);
  const perf = perfBars(results);
  yield* printBars("Classification golden set", scorecard.bars);
  yield* printBars("Perf", perf);
  const bySource = Object.entries(Object.groupBy(results, (r) => r.source)).map(
    ([source, group]) => `${source} ${group?.length ?? 0}`
  );
  yield* writeReport(
    "classify",
    [
      "# Classification golden set",
      "",
      `${cases.length} synthetic cases from \`packages/ai/evals/classify/\`. Sources: ${bySource.join(", ")}.`,
      "",
      "## Bars",
      "",
      barTable(scorecard.bars),
      "",
      "## Perf",
      "",
      barTable(perf),
      "",
      "## Misses",
      "",
      missTable(scorecard.misses),
      "",
    ].join("\n")
  );
  const failed = [...scorecard.bars, ...perf].some((bar) => !bar.pass);
  if (failed) {
    process.exitCode = 1;
  }
});

program.pipe(
  Effect.provide(JevLive.pipe(Layer.provide(FetchHttpClient.layer))),
  Effect.runPromise
);
