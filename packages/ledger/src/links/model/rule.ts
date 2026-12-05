import { Schema } from "effect";
import { LinkMethod } from "../../schema/link";
import { Rel } from "../../schema/relation";
import { Text } from "../../schema/text";
import { clopperPearsonLower } from "./bound";
import {
  Calibration,
  EvidenceKind,
  Level,
  Name,
  NameList,
  Names,
  Probability,
  Question,
  RuleStatus,
  Spread,
} from "./rows";

const GATE_BOUND = 0.97;
const MIN_LABELS = 200;

export const scoredKinds: ReadonlySet<string> = new Set([
  "similarity",
  "judgement",
]);

export const GateReceipt = Schema.Struct({
  rule: LinkMethod,
  relation: Schema.optional(Rel),
  populationHash: Text(64),
  modelVersion: Text(40),
  producer: Text(80),
  split: Text(80),
  sample: Schema.Literal("random-real"),
  n: Schema.Int.pipe(Schema.greaterThanOrEqualTo(MIN_LABELS)),
  correct: Schema.Int.pipe(Schema.nonNegative()),
  lower: Probability,
  bar: Probability,
  run: Text(80),
  resultHash: Text(64),
  at: Schema.DateTimeUtc,
}).pipe(
  Schema.filter(
    (receipt) =>
      (receipt.correct <= receipt.n &&
        Math.abs(
          receipt.lower - clopperPearsonLower(receipt.correct, receipt.n)
        ) < 1e-9 &&
        receipt.lower >= GATE_BOUND) ||
      "A receipt's bound is recomputed from its counts and must pass the gate"
  )
);
export type GateReceipt = typeof GateReceipt.Type;

const RuleFields = Schema.Struct({
  method: LinkMethod,
  kind: EvidenceKind,
  cue: Schema.optional(Name),
  key: Schema.optional(NameList),
  given: Schema.optional(NameList),
  names: Schema.optional(Schema.Array(Names)),
  spread: Schema.optional(Schema.Array(Spread)),
  from: Schema.optional(NameList),
  to: Schema.optional(NameList),
  rel: Schema.optional(Rel),
  level: Schema.optional(Level),
  question: Schema.optional(Question),
  status: Schema.optional(RuleStatus),
  prior: Schema.optional(Probability),
  show: Schema.optional(Probability),
  bar: Schema.optional(Probability),
  bars: Schema.optional(Schema.Record({ key: Rel, value: Probability })),
  calibration: Schema.optional(Calibration),
  receipts: Schema.optional(
    Schema.Array(GateReceipt).pipe(Schema.maxItems(20))
  ),
});
type RuleFields = typeof RuleFields.Type;

const unstated: ReadonlySet<string> = new Set(["asserted", "decision"]);

const ownReceipts = (rule: RuleFields, choice: boolean) =>
  (rule.receipts ?? []).every((receipt) => {
    const bar =
      choice && receipt.relation !== undefined
        ? rule.bars?.[receipt.relation]
        : rule.bar;
    return (
      receipt.rule === rule.method &&
      (receipt.relation !== undefined) === choice &&
      bar !== undefined &&
      receipt.bar === bar &&
      rule.calibration?.producer === receipt.producer &&
      rule.calibration.split !== receipt.split
    );
  });

const ruleProblem = (rule: RuleFields): string | undefined => {
  const choice = rule.question === "choice";
  const scored = scoredKinds.has(rule.kind);
  const receipts = rule.receipts ?? [];
  const units = new Set(receipts.map((receipt) => receipt.relation ?? ""));
  if (!unstated.has(rule.kind) && rule.status === undefined) {
    return "Every rule but `writer` and `decision` states whether it is a candidate or context";
  }
  if (choice && (rule.rel !== undefined || rule.bar !== undefined)) {
    return "A choice rule takes its relation from the judge's answer and a fixed bar per relation from `bars`";
  }
  if (!choice && rule.bars !== undefined) {
    return "Only a choice rule has a bar per relation";
  }
  if (scored && (rule.spread ?? []).length === 0) {
    return "A scored rule names the spread it matches";
  }
  if (choice && rule.spread?.includes("many")) {
    return "A choice rule matches only `spread: one`, because it can choose a clustering relation";
  }
  if (
    receipts.length > 0 &&
    !(scored && ownReceipts(rule, choice) && units.size === receipts.length)
  ) {
    return "Only a scored rule carries receipts: its own, one per gate unit, at that unit's fixed bar, measured on a split its calibration was not fitted on";
  }
  return;
};

export const Rule = RuleFields.pipe(
  Schema.filter((rule) => ruleProblem(rule) ?? true)
);
export type Rule = typeof Rule.Type;
