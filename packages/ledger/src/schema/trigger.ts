import { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import {
  isPlaceId,
  type PromptRef,
  PromptRefs,
  REFS_MISPLACED,
  refsPointAt,
} from "@avazal/triggers/schema/prompt";
import { MAX_SELECTED, Selection } from "@avazal/triggers/schema/selection";
import {
  TriggerName,
  TriggerPrompt,
} from "@avazal/triggers/schema/trigger-text";
import { Schema } from "effect";
import { PersonId, TriggerId, WorkId } from "./ids";

export const MAX_TRIGGERS = 100;

export const SlackMessageEvent = Schema.Literal("message", "reply");

const SlackChannelId = Schema.String.pipe(Schema.pattern(/^[CG][A-Z0-9]+$/));

export const LedgerSlackWhen = Schema.TaggedStruct("Message", {
  events: Selection(SlackMessageEvent),
  conditions: Schema.Tuple(
    Schema.Struct({
      fieldId: Schema.Literal("where"),
      op: Schema.TaggedStruct("Is", {
        values: Schema.NonEmptyArray(SlackChannelId).pipe(
          Schema.maxItems(MAX_SELECTED),
          Schema.filter((values) => new Set(values).size === values.length)
        ),
      }),
    })
  ),
  bots: Schema.optional(Schema.Boolean),
});
export type LedgerSlackWhen = typeof LedgerSlackWhen.Type;

export const LedgerTriggerSource = Schema.Union(
  LedgerGithubWhen,
  LedgerSlackWhen
);
export type LedgerTriggerSource = typeof LedgerTriggerSource.Type;

export const LedgerWhen = Schema.Struct({
  sources: Schema.Tuple(LedgerTriggerSource),
});
export type LedgerWhen = typeof LedgerWhen.Type;

const LedgerTriggerFields = Schema.Struct({
  name: TriggerName,
  scope: Schema.Literal("personal"),
  when: LedgerWhen,
  prompt: TriggerPrompt,
  condition: Schema.optional(TriggerPrompt),
  refs: Schema.optional(PromptRefs),
  routes: Schema.Tuple(Schema.TaggedStruct("Me", {})),
  origin: Schema.optional(Schema.Struct({ chainId: WorkId })),
});

const isSlackChannel = ({ id, kind }: PromptRef) =>
  kind === "channel" && !isPlaceId(id);

export const LedgerTriggerDraft = LedgerTriggerFields.pipe(
  Schema.filter(
    ({ refs = [] }) =>
      refs.every(isSlackChannel) || "A note can mention only Slack channels."
  ),
  Schema.filter(
    ({ prompt, refs = [] }) => refsPointAt(prompt, refs) || REFS_MISPLACED
  )
).annotations({
  identifier: "LedgerTriggerDraft",
  description:
    "A trigger's name, when and note. When it fires, the note is posted to every Slack channel `refs` mentions in it, or sent to its owner as a DM when it mentions none.",
});
export type LedgerTriggerDraft = typeof LedgerTriggerDraft.Type;

export const LedgerTrigger = Schema.Struct({
  ...LedgerTriggerFields.fields,
  id: TriggerId,
  ownerId: PersonId,
  enabled: Schema.Boolean,
  enabledAt: Schema.NullOr(Schema.DateTimeUtc),
  lastRunAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc,
}).annotations({ identifier: "LedgerTrigger" });
export type LedgerTrigger = typeof LedgerTrigger.Type;

export const Triggers = Schema.Struct({
  items: Schema.Array(LedgerTrigger).pipe(Schema.maxItems(MAX_TRIGGERS)),
});

export const TriggerRef = Schema.Struct({ id: TriggerId });

export const TriggerUpdate = Schema.Struct({
  id: TriggerId,
  draft: Schema.optional(LedgerTriggerDraft),
  enabled: Schema.optional(Schema.Boolean),
});
export type TriggerUpdate = typeof TriggerUpdate.Type;

export const TriggerEvent = Schema.Struct({
  pick: Schema.String,
  provider: Schema.Literal("github", "slack"),
  family: Schema.Literal("deployments", "pullRequests", "messages"),
  value: Schema.String,
  label: Schema.String,
  types: Schema.Array(Schema.String),
  conditions: Schema.Array(
    Schema.Literal("repositories", "branches", "chain", "bots", "where")
  ),
  ready: Schema.Boolean,
}).annotations({ identifier: "TriggerEvent" });
export type TriggerEvent = typeof TriggerEvent.Type;

export const TriggerEvents = Schema.Struct({
  items: Schema.Array(TriggerEvent),
  semanticConditions: Schema.optional(Schema.Boolean),
});

export const RecordedTriggerChannel = Schema.Struct({
  id: Schema.NonEmptyTrimmedString,
  name: Schema.String,
  workspace: Schema.String,
});

export const RecordedTriggerChannels = Schema.Struct({
  items: Schema.Array(RecordedTriggerChannel),
});

export const MAX_TRIGGER_CHANNELS = 500;

export const TriggerChannel = Schema.Struct({
  id: Schema.NonEmptyTrimmedString,
  name: Schema.String,
}).annotations({
  identifier: "TriggerChannel",
  description:
    "A Slack channel the Avazal bot is in, so a trigger's note can mention it and post there.",
});
export type TriggerChannel = typeof TriggerChannel.Type;

export const TriggerChannels = Schema.Struct({
  items: Schema.Array(TriggerChannel).pipe(
    Schema.maxItems(MAX_TRIGGER_CHANNELS)
  ),
});
