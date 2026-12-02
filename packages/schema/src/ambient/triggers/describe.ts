import { Schema } from "effect";
import { TriggerSensitivity } from "../policy";
import { GithubDraft, GithubDraftReply } from "./github-draft";
import { PromptRefs, REFS_MISPLACED, refsPointAt } from "./prompt";
import { WHEN_SOURCES } from "./sources";
import { ListAction, TriggerDraft, TriggerScope } from "./trigger";

const mode = Schema.Literal("draft", "post");

const { from, item, where } = WHEN_SOURCES.message.describeFields;

export const DescribedWhen = Schema.Union(
  Schema.Struct({
    kind: Schema.Literal("message"),
    where,
    notIn: where,
    from,
    notFrom: from,
    item,
    every: Schema.optional(Schema.Boolean),
  }),
  Schema.Struct({
    kind: Schema.Literal("schedule"),
    ...WHEN_SOURCES.schedule.describeFields,
  })
);
export type DescribedWhen = typeof DescribedWhen.Type;

export const DescribedRoute = Schema.Union(
  Schema.TaggedStruct("Me", {}),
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

export const MAX_UNSUPPORTED = 4;

export const Described = Schema.Struct({
  when: DescribedWhen,
  agent: Schema.optional(Schema.NonEmptyTrimmedString),
  routes: Schema.Array(DescribedRoute),
  sensitivity: Schema.optional(TriggerSensitivity),
  unsupported: Schema.optional(
    Schema.Array(Schema.NonEmptyTrimmedString).pipe(
      Schema.maxItems(MAX_UNSUPPORTED)
    )
  ),
});
export type Described = typeof Described.Type;

export const Clarify = Schema.TaggedStruct("Clarify", {
  question: Schema.NonEmptyTrimmedString,
  choices: Schema.Array(Schema.NonEmptyTrimmedString).pipe(Schema.maxItems(8)),
});
export type Clarify = typeof Clarify.Type;

export const DESCRIBE_TEXT_MAX = 1000;

const DescribeFields = Schema.Struct({
  text: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(DESCRIBE_TEXT_MAX)),
  refs: Schema.optional(PromptRefs),
  scope: Schema.optional(TriggerScope),
  current: Schema.optional(TriggerDraft),
});

const validRefs = ({ refs = [], text }: typeof DescribeFields.Type) =>
  refsPointAt(text, refs) || REFS_MISPLACED;

export const DescribeInput = DescribeFields.pipe(Schema.filter(validRefs));
export type DescribeInput = typeof DescribeInput.Type;

export const DescribeReply = Schema.Union(
  Schema.TaggedStruct("Drafted", {
    draft: TriggerDraft,
    notes: Schema.Array(Schema.String),
    unsupported: Schema.optionalWith(Schema.Array(Schema.String), {
      default: () => [],
    }),
  }),
  Clarify
);
export type DescribeReply = typeof DescribeReply.Type;

export const ComposeDescribeInput = Schema.Struct({
  ...DescribeFields.fields,
  currentGithub: Schema.optional(GithubDraft),
}).pipe(Schema.filter(validRefs));
export type ComposeDescribeInput = typeof ComposeDescribeInput.Type;

export const ComposeDescribeReply = Schema.Union(
  DescribeReply,
  GithubDraftReply
);
export type ComposeDescribeReply = typeof ComposeDescribeReply.Type;
