import { TriggerDescriber } from "@avazal/ambient/ports/trigger-describer";
import { Array as Arr, Effect, Option } from "effect";
import { barTable } from "../report";
import { defineSuite, everyBarPasses, readCases } from "../suite";
import {
  promptOf,
  type TriggerDescribeCase,
  TriggerDescribeCaseFile,
} from "../trigger-describe/case";
import { EVAL_MEMBER } from "../trigger-describe/directory";
import { expectedFields } from "../trigger-describe/expected";
import {
  type DescribeResult,
  describeBars,
  missTable,
} from "../trigger-describe/scorecard";

export const triggerDescribeCases = readCases(
  TriggerDescribeCaseFile,
  "trigger-describe",
  "cases.json"
);

const baseOf = (testCase: TriggerDescribeCase) =>
  Effect.map(triggerDescribeCases, (cases) =>
    Option.flatMap(Option.fromNullable(testCase.base), (id) =>
      Option.flatMap(
        Arr.findFirst(cases, (other) => other.id === id),
        expectedFields
      )
    )
  );

const runCase = (testCase: TriggerDescribeCase) =>
  Effect.gen(function* () {
    const describer = yield* TriggerDescriber;
    const base = yield* baseOf(testCase);
    return {
      case: testCase,
      expected: expectedFields(testCase),
      reply: yield* describer.describe(EVAL_MEMBER, {
        ...promptOf(testCase),
        scope: testCase.scope,
        current: Option.getOrUndefined(base)?.draft,
      }),
    } satisfies DescribeResult;
  }).pipe(Effect.annotateLogs({ caseId: testCase.id }));

const score = (results: readonly DescribeResult[]) => {
  const bars = describeBars(results);
  return {
    bars,
    report: [
      "# Trigger describe",
      "",
      `${results.length} cases from \`packages/ai/evals/trigger-describe/\`. Scored on exact agent, when and routes, the ask-first note and whether the unsupported asks were flagged.`,
      "",
      "## Bars",
      "",
      barTable(bars),
      "",
      "## Misses",
      "",
      missTable(results),
      "",
    ].join("\n"),
  };
};

export const triggerDescribeSuite = defineSuite({
  name: "trigger-describe",
  title: "Trigger describe",
  concurrency: 4,
  cases: triggerDescribeCases,
  idOf: (testCase) => testCase.id,
  run: runCase,
  score,
  gate: everyBarPasses,
});
