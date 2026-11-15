import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";
import { classifyFacts } from "../src/services/classification/classify-facts";
import { JevLive, jevCostUsd } from "../src/services/jev/jev";
import type { ClassifyCase } from "./classify-case";
import { type CaseResult, scoreClassification } from "./classify-scorecard";
import { loadClassifyCases } from "./load-cases";
import { perfBars } from "./perf";
import { barTable, printBars, writeReport } from "./report";

const CONCURRENCY = 6;

const runCase = (testCase: ClassifyCase) =>
  Effect.gen(function* () {
    const started = yield* Clock.currentTimeMillis;
    const outcome = yield* classifyFacts(testCase.input);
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
  const perf = perfBars(
    { title: "Classify", costPerThousandUsd: 0.1 },
    results
  );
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
      "## Tab misses",
      "",
      missTable(scorecard.misses),
      "",
    ].join("\n")
  );
  if ([...scorecard.bars, ...perf].some((bar) => !bar.pass)) {
    process.exitCode = 1;
  }
});

program.pipe(
  Effect.provide(JevLive.pipe(Layer.provide(FetchHttpClient.layer))),
  Effect.runPromise
);
