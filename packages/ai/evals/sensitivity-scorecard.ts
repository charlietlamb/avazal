import {
  matchesWhen,
  scoresOf,
  type TriggerScores,
} from "@avazal/ambient/domain/triggers/match";
import { MessageType } from "@avazal/schema/ambient/classification";
import {
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import type { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr } from "effect";
import type { AmbientResult } from "./ambient-scorecard";
import { type Bar, percent, ratio } from "./suite";

interface Judgement {
  readonly actual: boolean;
  readonly bar: (sensitivity: TriggerSensitivity) => number;
  readonly matches: (sensitivity: TriggerSensitivity) => boolean;
  readonly p: number;
  readonly question: string;
}

const NO_FACTS = { where: [], from: [] };

const GRID = Arr.makeBy(50, (index) => (50 + index) / 100);

const judgement = (
  result: AmbientResult,
  scores: TriggerScores,
  condition: TriggerCondition,
  fields: Omit<Judgement, "matches">
): Judgement => ({
  ...fields,
  matches: (sensitivity) =>
    matchesWhen([condition], result.label, scores, NO_FACTS, sensitivity),
});

const typeJudgements = (result: AmbientResult): readonly Judgement[] => {
  const expected = result.case.expected.type;
  const scores = scoresOf(result.label, result.answers);
  return expected === undefined
    ? []
    : MessageType.literals.map((type) =>
        judgement(
          result,
          scores,
          { fieldId: "type", op: { _tag: "Is", values: [type] } },
          {
            question: `message_type = ${type}`,
            actual: expected === type,
            p: scores.messageType[type] ?? 0,
            bar: (sensitivity) => TRIGGER_SENSITIVITY[sensitivity].type[type],
          }
        )
      );
};

const aboutJudgements = (result: AmbientResult): readonly Judgement[] =>
  Object.entries(result.case.expected.about ?? {}).map(([topic, actual]) => {
    const scores = scoresOf(result.label, result.answers, topic);
    return judgement(
      result,
      scores,
      { fieldId: "about", op: { _tag: "Contains", text: topic } },
      {
        question: "about topic",
        actual,
        p: scores.about ?? 0,
        bar: (sensitivity) => TRIGGER_SENSITIVITY[sensitivity].about,
      }
    );
  });

const judgements = (results: readonly AmbientResult[]) =>
  results.flatMap((result) => [
    ...typeJudgements(result),
    ...aboutJudgements(result),
  ]);

const measure = (
  found: readonly Judgement[],
  fires: (judged: Judgement) => boolean
) => {
  const fired = found.filter(fires);
  const hits = fired.filter(({ actual }) => actual).length;
  const expected = found.filter(({ actual }) => actual).length;
  return {
    fired: fired.length,
    hits,
    expected,
    precision: ratio(hits, fired.length),
    recall: ratio(hits, expected),
  };
};

const supportNeeded = (target: number) => Math.round(1 / (1 - target));

const sweep = (found: readonly Judgement[], target: number) => {
  const points = GRID.map((threshold) => ({
    threshold,
    ...measure(found, ({ p }) => p >= threshold),
  }));
  return points.find(
    (point, index) =>
      point.fired > 0 &&
      points
        .slice(index)
        .every(({ fired, precision }) => fired === 0 || precision >= target)
  );
};

export const sensitivityBars = (results: readonly AmbientResult[]): Bar[] => {
  const found = judgements(results);
  return TriggerSensitivity.literals.flatMap((sensitivity) => {
    const level = measure(found, (judged) => judged.matches(sensitivity));
    const { precision } = TRIGGER_SENSITIVITY[sensitivity];
    return [
      {
        name: `${sensitivity} trigger precision`,
        target: `>= ${percent(precision)}`,
        value: `${percent(level.precision)} (${level.hits}/${level.fired})`,
        pass: level.precision >= precision,
      },
      {
        name: `${sensitivity} trigger recall (reported)`,
        target: "report",
        value: `${percent(level.recall)} (${level.hits}/${level.expected})`,
        pass: true,
      },
    ];
  });
};

const sweepRow = (
  question: string,
  found: readonly Judgement[],
  sensitivity: TriggerSensitivity
) => {
  const { precision } = TRIGGER_SENSITIVITY[sensitivity];
  const bar = found[0]?.bar(sensitivity) ?? 1;
  const atBar = measure(found, (judged) => judged.matches(sensitivity));
  const best = sweep(found, precision);
  const needed = supportNeeded(precision);
  const evidence =
    best !== undefined && best.fired >= needed
      ? "supported"
      : `too few positives (${best?.fired ?? 0}/${needed}), keep the policy bar`;
  return `| ${question} | ${sensitivity} | ${bar.toFixed(2)} | ${percent(atBar.precision)} (${atBar.hits}/${atBar.fired}) | ${percent(atBar.recall)} (${atBar.hits}/${atBar.expected}) | ${best?.threshold.toFixed(2) ?? "none"} | ${evidence} |`;
};

export const sweepTable = (results: readonly AmbientResult[]) => {
  const found = judgements(results);
  const questions = Arr.dedupe(found.map(({ question }) => question));
  return [
    "| Question | Level | Policy bar | Precision at bar | Recall at bar | Lowest bar meeting target | Evidence |",
    "|---|---|---|---|---|---|---|",
    ...questions.flatMap((question) => {
      const asked = found.filter((judged) => judged.question === question);
      return TriggerSensitivity.literals.map((sensitivity) =>
        sweepRow(question, asked, sensitivity)
      );
    }),
  ].join("\n");
};
