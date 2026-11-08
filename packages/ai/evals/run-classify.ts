import { FetchHttpClient } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";
import { classifyFacts } from "../src/services/classification/classify-facts";
import { JevLive, jevCostUsd } from "../src/services/jev/jev";
import type { ClassifyCase } from "./classify-case";
import { type CaseResult, scoreClassification } from "./classify-scorecard";
import { type EvalLabelSet, loadLabelSet, NO_LABELS } from "./eval-labels";
import { isLabelCase, labelBars, labelMissTable } from "./label-scorecard";
import { loadClassifyCases } from "./load-cases";
import { perfBars } from "./perf";
import { barTable, printBars, writeReport } from "./report";

const CONCURRENCY = 6;

const runCase = (testCase: ClassifyCase, labelSet: EvalLabelSet) =>
  Effect.gen(function* () {
    const started = yield* Clock.currentTimeMillis;
    const outcome = yield* classifyFacts(testCase.input, {
      override: testCase.override ?? null,
      labels: labelSet.labels,
      labelOverrides: new Map(),
    });
    const finished = yield* Clock.currentTimeMillis;
    return {
      case: testCase,
      tab: outcome.classification.tab,
      source: outcome.classification.source,
      fromPerson: outcome.classification.fromPerson,
      needsReply: outcome.classification.needsReply,
      labels: outcome.assignments.map(({ labelId }) =>
        labelSet.nameOf(labelId)
      ),
      labelScores: Object.fromEntries(
        outcome.labels.map(({ labelId, probability }) => [
          labelSet.nameOf(labelId),
          probability,
        ])
      ),
      latencyMs: finished - started,
      costUsd: outcome.usage === null ? 0 : jevCostUsd(outcome.usage),
    } satisfies CaseResult;
  });

const runAll = (
  cases: readonly ClassifyCase[],
  labelsFor: (testCase: ClassifyCase) => EvalLabelSet
) =>
  Effect.forEach(cases, (testCase) => runCase(testCase, labelsFor(testCase)), {
    concurrency: CONCURRENCY,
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
  const standard = yield* loadLabelSet("labels-standard");
  const extended = yield* loadLabelSet("labels-extended");
  const results = yield* runAll(cases, (testCase) =>
    isLabelCase({ case: testCase }) ? standard : NO_LABELS
  );
  const scorecard = scoreClassification(results);
  const labels = labelBars(
    results,
    standard.labels.map((label) => label.name)
  );
  const withoutLabels = yield* runAll(cases, () => NO_LABELS);
  const withTenLabels = yield* runAll(cases, () => extended);
  const perf = [
    ...perfBars({ title: "0 labels", costPerThousandUsd: 0.1 }, withoutLabels),
    ...perfBars(
      {
        title: `${extended.labels.length} labels`,
        costPerThousandUsd: 0.2,
      },
      withTenLabels
    ),
  ];
  yield* printBars("Classification golden set", scorecard.bars);
  yield* printBars("Labels (labels-standard.json)", labels);
  yield* printBars("Perf", perf);
  const bySource = Object.entries(Object.groupBy(results, (r) => r.source)).map(
    ([source, group]) => `${source} ${group?.length ?? 0}`
  );
  yield* writeReport(
    "classify",
    [
      "# Classification golden set",
      "",
      `${cases.length} synthetic cases from \`packages/ai/evals/classify/\`. Sources: ${bySource.join(", ")}. Label cases run with \`labels-standard.json\`; the rest with no labels.`,
      "",
      "## Bars",
      "",
      barTable(scorecard.bars),
      "",
      "## Labels",
      "",
      `${results.filter(isLabelCase).length} label cases.`,
      "",
      barTable(labels),
      "",
      "## Perf",
      "",
      `Every case run twice: with no labels and with \`labels-extended.json\` (${extended.labels.length} labels).`,
      "",
      barTable(perf),
      "",
      "## Tab misses",
      "",
      missTable(scorecard.misses),
      "",
      "## Label misses",
      "",
      labelMissTable(results),
      "",
    ].join("\n")
  );
  const failed = [...scorecard.bars, ...labels, ...perf].some(
    (bar) => !bar.pass
  );
  if (failed) {
    process.exitCode = 1;
  }
});

program.pipe(
  Effect.provide(JevLive.pipe(Layer.provide(FetchHttpClient.layer))),
  Effect.runPromise
);
