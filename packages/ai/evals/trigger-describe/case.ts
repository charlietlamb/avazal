import {
  DescribedRoute,
  DescribedWhen,
} from "@avazal/schema/ambient/triggers/describe";
import {
  type PromptRef,
  PromptRefTarget,
  refText,
} from "@avazal/schema/ambient/triggers/prompt";
import { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { Schema } from "effect";

const Clarifies = Schema.Struct({ kind: Schema.Literal("Clarify") });

const Drafts = Schema.Struct({
  kind: Schema.Literal("Drafted"),
  agent: Schema.optional(Schema.NonEmptyTrimmedString),
  when: DescribedWhen,
  routes: Schema.Array(DescribedRoute),
  unsupported: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  asksFirst: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});

export const TriggerDescribeCase = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  refs: Schema.optionalWith(Schema.Array(PromptRefTarget), {
    default: () => [],
  }),
  scope: Schema.optional(TriggerScope),
  base: Schema.optional(Schema.String),
  postNegative: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  expect: Schema.Union(Clarifies, Drafts),
});
export type TriggerDescribeCase = typeof TriggerDescribeCase.Type;

export const TriggerDescribeCaseFile = Schema.Array(TriggerDescribeCase);

export const promptOf = ({
  refs,
  text,
}: Pick<TriggerDescribeCase, "refs" | "text">) => {
  const placed: PromptRef[] = [];
  for (const target of refs) {
    const start = text.indexOf(refText(target), placed.at(-1)?.end ?? 0);
    if (start < 0) {
      throw new Error(`${refText(target)} is not in "${text}"`);
    }
    placed.push({ ...target, start, end: start + refText(target).length });
  }
  return { text, refs: placed };
};
