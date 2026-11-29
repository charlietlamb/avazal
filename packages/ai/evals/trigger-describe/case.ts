import {
  DescribedRoute,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import { Schema } from "effect";

const Clarifies = Schema.Struct({ kind: Schema.Literal("Clarify") });

const Drafts = Schema.Struct({
  kind: Schema.Literal("Drafted"),
  agent: Schema.optional(Schema.NonEmptyTrimmedString),
  when: DescribedWhen,
  routes: Schema.Array(DescribedRoute),
  asksFirst: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});

export const TriggerDescribeCase = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  base: Schema.optional(Schema.String),
  postNegative: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  expect: Schema.Union(Clarifies, Drafts),
});
export type TriggerDescribeCase = typeof TriggerDescribeCase.Type;

export const TriggerDescribeCaseFile = Schema.Array(TriggerDescribeCase);
