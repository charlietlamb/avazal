import { Schema } from "effect";
import frozen from "./results/frozen-confirm.json";

const Pick = Schema.Struct({
  rel: Schema.String,
  source: Schema.String,
  target: Schema.String,
  final: Schema.Number,
  feature: Schema.Number,
  stage: Schema.String,
});

const Class = Schema.Struct({
  suggested: Schema.NonNegativeInt,
  precision: Schema.NullOr(Schema.Number),
  links: Schema.Struct({
    total: Schema.NonNegativeInt,
    recall: Schema.NullOr(Schema.Number),
    endpointRecall: Schema.NullOr(Schema.Number),
  }),
  wrong: Schema.Array(Pick),
});

const GateCounts = Schema.Struct({
  n: Schema.NonNegativeInt,
  correct: Schema.NonNegativeInt,
});

const FrozenReceipt = Schema.Struct({
  corpus: Schema.String,
  variant: Schema.Literal(frozen.variant),
  judge: Schema.Literal(frozen.judge),
  latency: Schema.Struct({
    unembeddedDecisions: Schema.Literal(0),
    failedCalls: Schema.Literal(0),
  }),
  gates: Schema.Record({
    key: Schema.String,
    value: Schema.NullOr(GateCounts),
  }),
  twoKeyGates: Schema.Record({
    key: Schema.String,
    value: Schema.NullOr(GateCounts),
  }),
  test: Schema.Struct({
    split: Schema.Literal("test"),
    classes: Schema.Record({ key: Schema.String, value: Class }),
  }),
});

export type WorkItemReceiptData = typeof FrozenReceipt.Type;
export type WorkItemReceiptClass = typeof Class.Type;
export type WorkItemReceiptPick = typeof Pick.Type;

export const decodeWorkItemReceipt = Schema.decodeUnknownSync(
  Schema.parseJson(FrozenReceipt)
);
