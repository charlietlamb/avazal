import { Schema } from "effect";
import { WHEN_SOURCES } from "./sources";
import { ListAction, TriggerDraft } from "./trigger";

const mode = Schema.Literal("draft", "post");

export const DescribedWhen = Schema.Union(
  Schema.Struct({
    kind: Schema.Literal("message"),
    ...WHEN_SOURCES.message.describeFields,
  }),
  Schema.Struct({
    kind: Schema.Literal("schedule"),
    ...WHEN_SOURCES.schedule.describeFields,
  })
);
export type DescribedWhen = typeof DescribedWhen.Type;

export const DescribedRoute = Schema.Union(
  Schema.TaggedStruct("Thread", { mode }),
  Schema.TaggedStruct("Channel", {
    channel: Schema.NonEmptyTrimmedString,
    mode,
  }),
  Schema.TaggedStruct("List", {
    channel: Schema.optional(Schema.NonEmptyTrimmedString),
    list: Schema.NonEmptyTrimmedString,
    action: Schema.optional(ListAction),
    comment: Schema.optional(Schema.Boolean),
  })
);
export type DescribedRoute = typeof DescribedRoute.Type;

export const Described = Schema.Struct({
  name: Schema.NonEmptyTrimmedString,
  when: DescribedWhen,
  agent: Schema.optional(Schema.NonEmptyTrimmedString),
  prompt: Schema.NonEmptyTrimmedString,
  routes: Schema.Array(DescribedRoute),
});
export type Described = typeof Described.Type;

export const Clarify = Schema.TaggedStruct("Clarify", {
  question: Schema.NonEmptyTrimmedString,
  choices: Schema.Array(Schema.NonEmptyTrimmedString).pipe(Schema.maxItems(8)),
});
export type Clarify = typeof Clarify.Type;

export const DESCRIBE_TEXT_MAX = 1000;

export const DescribeInput = Schema.Struct({
  text: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(DESCRIBE_TEXT_MAX)),
  current: Schema.optional(TriggerDraft),
});
export type DescribeInput = typeof DescribeInput.Type;

export const DescribeReply = Schema.Union(
  Schema.TaggedStruct("Drafted", {
    draft: TriggerDraft,
    notes: Schema.Array(Schema.String),
  }),
  Clarify
);
export type DescribeReply = typeof DescribeReply.Type;
