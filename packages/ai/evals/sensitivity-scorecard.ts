import {
  matchesWhen,
  scoresOf,
  type TriggerScores,
} from "@avazal/ambient/domain/triggers/match";
import { MessageType } from "@avazal/schema/ambient/classification";
import {
  type SensitivityLevel,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import type { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import { Array as Arr, Order } from "effect";
import type { AmbientResult } from "./ambient-scorecard";
import { type Bar, percent, ratio, wilson } from "./suite";

const QUESTION_BAR = {
  message_type: "type",
  "about topic": "about",
} as const satisfies Record<string, keyof SensitivityLevel>;

type Question = keyof typeof QUESTION_BAR;

interface Judgement {
  readonly actual: boolean;
  readonly matches: (sensitivity: TriggerSensitivity) => boolean;
  readonly p: number;
  readonly question: Question;
}

const NO_FACTS = { events: [], mentioned: [], where: [], from: [] };

const GRID = Arr.makeBy(49, (index) => (51 + index) / 100);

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
            question: "message_type",
            actual: expected === type,
            p: scores.messageType[type] ?? 0,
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
      { question: "about topic", actual, p: scores.about ?? 0 }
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
    interval: wilson(hits, fired.length),
  };
};

type Measured = ReturnType<typeof measure>;

const confident = ({ fired, interval }: Measured, target: number) =>
  fired > 0 && interval.low >= target;

const byLowerBound = Order.mapInput(
  Order.number,
  ({ interval }: Measured) => interval.low
);

const calibrate = (found: readonly Judgement[], target: number) => {
  const points = Arr.map(GRID, (threshold) => ({
    threshold,
    ...measure(found, ({ p }) => p >= threshold),
  }));
  const lowest = points.find(
    (point, index) =>
      confident(point, target) &&
      points
        .slice(index)
        .every(({ fired, precision }) => fired === 0 || precision >= target)
  );
  return lowest === undefined
    ? { ...Arr.max(points, byLowerBound), supported: false }
    : { ...lowest, supported: true };
};

const precisionOf = ({ precision, hits, fired, interval }: Measured) =>
  `${percent(precision)} (${hits}/${fired}; 95% CI ${percent(interval.low)}–${percent(interval.high)})`;

const recallOf = ({ recall, hits, expected }: Measured) =>
  `${percent(recall)} (${hits}/${expected})`;

export const sensitivityBars = (results: readonly AmbientResult[]): Bar[] => {
  const found = judgements(results);
  return TriggerSensitivity.literals.flatMap((sensitivity) => {
    const level = measure(found, (judged) => judged.matches(sensitivity));
    const { precision } = TRIGGER_SENSITIVITY[sensitivity];
    return [
      {
        name: `${sensitivity} trigger precision`,
        target: `95% CI low >= ${percent(precision)}`,
        value: precisionOf(level),
        pass: confident(level, precision),
      },
      {
        name: `${sensitivity} trigger recall (reported)`,
        target: "report",
        value: recallOf(level),
        pass: true,
      },
    ];
  });
};

const sweepRow = (
  question: Question,
  found: readonly Judgement[],
  sensitivity: TriggerSensitivity
) => {
  const level = TRIGGER_SENSITIVITY[sensitivity];
  const atBar = measure(found, (judged) => judged.matches(sensitivity));
  const best = calibrate(found, level.precision);
  const support = best.supported ? "" : " (below target)";
  return `| ${question} | ${sensitivity} | ${level[QUESTION_BAR[question]].toFixed(2)} | ${precisionOf(atBar)} | ${recallOf(atBar)} | ${best.threshold.toFixed(2)}${support} | ${precisionOf(best)} | ${recallOf(best)} |`;
};

export const sweepTable = (results: readonly AmbientResult[]) => {
  const found = judgements(results);
  return [
    "| Question | Level | Policy bar | Precision at bar | Recall at bar | Calibrated bar | Precision there | Recall there |",
    "|---|---|---|---|---|---|---|---|",
    ...Arr.dedupe(found.map(({ question }) => question)).flatMap((question) => {
      const asked = found.filter((judged) => judged.question === question);
      return TriggerSensitivity.literals.map((sensitivity) =>
        sweepRow(question, asked, sensitivity)
      );
    }),
  ].join("\n");
};
