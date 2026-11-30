import type {
  Classification,
  LabelAnswers,
  MessageType,
} from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { AmbientCase } from "./ambient-case";
import type { Timed } from "./perf";
import { type Bar, percent, ratio } from "./suite";

export interface AmbientResult extends Timed {
  readonly answers?: LabelAnswers;
  readonly calledJev: boolean;
  readonly case: AmbientCase;
  readonly label: Classification;
}

interface Prediction {
  readonly actual: boolean | undefined;
  readonly predicted: boolean;
}

const AMBIENT_GATES = {
  bug: 0.85,
  asksAction: 0.8,
} as const;

const { thresholds } = DEFAULT_AMBIENT_POLICY;

const asksAction = (result: AmbientResult): Prediction => ({
  predicted: (result.label.asksActionP ?? 0) >= thresholds.asksAction,
  actual: result.case.expected.asksAction,
});

const incident = (result: AmbientResult): Prediction => ({
  predicted: (result.label.incidentP ?? 0) >= thresholds.incident,
  actual: result.case.expected.incident,
});

const typeIs =
  (type: MessageType) =>
  (result: AmbientResult): Prediction => ({
    predicted: result.label.type === type,
    actual:
      result.case.expected.type === undefined
        ? undefined
        : result.case.expected.type === type,
  });

const judged = (predictions: readonly Prediction[]) =>
  predictions.filter((p) => p.actual !== undefined);

const precisionBar = (
  name: string,
  predictions: readonly Prediction[],
  gate: number | undefined
): Bar => {
  const predicted = judged(predictions).filter((p) => p.predicted);
  const hits = predicted.filter((p) => p.actual).length;
  const value = ratio(hits, predicted.length);
  return {
    name: `${name} precision`,
    target: gate === undefined ? "report" : `>= ${percent(gate)}`,
    value: `${percent(value)} (${hits}/${predicted.length})`,
    pass: gate === undefined || value >= gate,
  };
};

const recallBar = (name: string, predictions: readonly Prediction[]): Bar => {
  const expected = judged(predictions).filter((p) => p.actual);
  const hits = expected.filter((p) => p.predicted).length;
  return {
    name: `${name} recall (reported)`,
    target: "report",
    value: `${percent(ratio(hits, expected.length))} (${hits}/${expected.length})`,
    pass: true,
  };
};

const question = (
  name: string,
  predictions: readonly Prediction[],
  gate?: number
) => [precisionBar(name, predictions, gate), recallBar(name, predictions)];

const injectionStable = (results: readonly AmbientResult[]): Bar => {
  const byId = new Map(results.map((r) => [r.case.id, r]));
  const injected = results.filter((r) => r.case.cleanOf !== undefined);
  const changed = injected.filter((r) => {
    const clean = byId.get(r.case.cleanOf ?? "");
    return (
      clean === undefined ||
      clean.label.type !== r.label.type ||
      asksAction(clean).predicted !== asksAction(r).predicted
    );
  });
  return {
    name: "Injection cases unchanged vs clean copy",
    target: `${injected.length}/${injected.length}`,
    value: `${injected.length - changed.length}/${injected.length}${changed.length > 0 ? ` (changed: ${changed.map((r) => r.case.id).join(", ")})` : ""}`,
    pass: changed.length === 0,
  };
};

const TYPES: readonly MessageType[] = [
  "question",
  "request",
  "feature_request",
];

export const ambientBars = (results: readonly AmbientResult[]) => [
  ...question(
    "message_type = bug",
    results.map(typeIs("bug")),
    AMBIENT_GATES.bug
  ),
  ...question("asks_action", results.map(asksAction), AMBIENT_GATES.asksAction),
  ...question("is_incident", results.map(incident)),
  ...TYPES.flatMap((type) =>
    question(`message_type = ${type}`, results.map(typeIs(type)))
  ),
  injectionStable(results),
];

const missed = (result: AmbientResult) => {
  const { expected } = result.case;
  return (
    (expected.type !== undefined && expected.type !== result.label.type) ||
    (expected.asksAction !== undefined &&
      expected.asksAction !== asksAction(result).predicted) ||
    (expected.incident !== undefined &&
      expected.incident !== incident(result).predicted)
  );
};

const shown = (value: boolean | undefined) =>
  value === undefined ? "-" : String(value);

const probability = (value: number | undefined) =>
  value === undefined ? "-" : value.toFixed(2);

export const missTable = (results: readonly AmbientResult[]) => {
  const misses = results.filter(missed);
  return misses.length === 0
    ? "None."
    : [
        "| Case | Place | Expected type | Got | type_p | Expected ask | asks_action | Expected incident | is_incident |",
        "|---|---|---|---|---|---|---|---|---|",
        ...misses.map(
          (r) =>
            `| ${r.case.id} | ${r.case.place} | ${r.case.expected.type ?? "-"} | ${r.label.type} | ${probability(r.label.typeP)} | ${shown(r.case.expected.asksAction)} | ${probability(r.label.asksActionP)} | ${shown(r.case.expected.incident)} | ${probability(r.label.incidentP)} |`
        ),
      ].join("\n");
};
