import { Clock, Effect } from "effect";
import { classifyFacts } from "../../src/services/classification/classify-facts";
import { jevCostUsd } from "../../src/services/jev/jev";
import { type ClassifyCase, ClassifyCaseFile } from "../classify-case";
import { type CaseResult, scoreClassification } from "../classify-scorecard";
import { perfBars } from "../perf";
import { barTable } from "../report";
import { defineSuite, everyBarPasses, readCases } from "../suite";

const CLASSIFY_FILES = [
  "needs-reply.json",
  "person-no-reply.json",
  "automated.json",
  "hard.json",
  "injection.json",
] as const;

export const classifyCases = Effect.forEach(CLASSIFY_FILES, (file) =>
  readCases(ClassifyCaseFile, "classify", file)
).pipe(Effect.map((files) => files.flat()));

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

const score = (results: readonly CaseResult[]) => {
  const scorecard = scoreClassification(results);
  const perf = perfBars(
    { title: "Classify", costPerThousandUsd: 0.1, unit: "emails" },
    results
  );
  const bySource = Object.entries(Object.groupBy(results, (r) => r.source)).map(
    ([source, group]) => `${source} ${group?.length ?? 0}`
  );
  return {
    bars: [...scorecard.bars, ...perf],
    report: [
      "# Classification golden set",
      "",
      `${results.length} synthetic cases from \`packages/ai/evals/classify/\`. Sources: ${bySource.join(", ")}.`,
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
    ].join("\n"),
  };
};

export const classifySuite = defineSuite({
  name: "classify",
  title: "Classification golden set",
  concurrency: 6,
  cases: classifyCases,
  idOf: (testCase) => testCase.id,
  run: runCase,
  score,
  gate: everyBarPasses,
});
