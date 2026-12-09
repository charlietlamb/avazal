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
  conditions: Schema.Union(
    Schema.Tuple(),
    Schema.Tuple(
      Schema.Struct({
        fieldId: Schema.Literal("where"),
        op: Schema.TaggedStruct("Is", {
          values: Schema.NonEmptyArray(SlackChannelId).pipe(
            Schema.maxItems(MAX_SELECTED),
            Schema.filter((values) => new Set(values).size === values.length)
          ),
        }),
      })
    )
  ),
  bots: Schema.optional(Schema.Boolean),
});
export type LedgerSlackWhen = typeof LedgerSlackWhen.Type;

export const GMAIL_RESULT = "New Gmail mail was received.";

export const LedgerGmailWhen = Schema.TaggedStruct("GmailReceived", {
  mailboxId: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(128)),
});

export const LedgerTriggerSource = Schema.Union(
  LedgerGithubWhen,
  LedgerSlackWhen,
  LedgerGmailWhen
);
export type LedgerTriggerSource = typeof LedgerTriggerSource.Type;

export const LedgerWhen = Schema.Struct({
  sources: Schema.Tuple(LedgerTriggerSource),
});
export type LedgerWhen = typeof LedgerWhen.Type;

export const LedgerTriggerScope = Schema.Literal("personal", "organization");
export type LedgerTriggerScope = typeof LedgerTriggerScope.Type;

const LedgerTriggerFields = Schema.Struct({
  name: TriggerName,
  scope: LedgerTriggerScope,
  when: LedgerWhen,
  prompt: TriggerPrompt,
  condition: Schema.optional(TriggerPrompt),
  refs: Schema.optional(PromptRefs),
  routes: Schema.Tuple(
    Schema.Union(
      Schema.TaggedStruct("Me", {}),
      Schema.TaggedStruct("InAvazal", {})
    )
  ),
  origin: Schema.optional(Schema.Struct({ chainId: WorkId })),
});

const isSlackChannel = ({ id, kind }: PromptRef) =>
  kind === "channel" && !isPlaceId(id);

const gmailDeliveryAllowed = ({
  condition,
  origin,
  prompt,
  refs = [],
  routes,
  scope,
}: typeof LedgerTriggerFields.Type) =>
  condition === undefined &&
  refs.length === 0 &&
  origin === undefined &&
  (routes[0]._tag === "InAvazal"
    ? prompt === GMAIL_RESULT
    : scope === "personal");

export const LedgerTriggerDraft = LedgerTriggerFields.pipe(
  Schema.filter((draft) =>
    draft.when.sources[0]._tag === "GmailReceived"
      ? gmailDeliveryAllowed(draft) ||
        "Gmail triggers can only send a private DM without Slack mentions or conditions."
      : draft.routes[0]._tag === "Me" ||
        "Only Gmail triggers can run in Avazal."
  ),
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
    "A trigger's name, when and destination. Gmail notes use only a generic event and DM the owner; legacy Gmail triggers record in Avazal. Other notes can post to Slack channels mentioned in the note.",
});
export type LedgerTriggerDraft = typeof LedgerTriggerDraft.Type;

export const TriggerChannel = Schema.Struct({
  id: Schema.NonEmptyTrimmedString,
  name: Schema.String,
}).annotations({
  identifier: "TriggerChannel",
  description:
    "A Slack channel the Avazal bot is in, so a trigger's note can mention it and post there.",
});
export type TriggerChannel = typeof TriggerChannel.Type;

export const LedgerTrigger = Schema.Struct({
  ...LedgerTriggerFields.fields,
  postIn: Schema.Array(TriggerChannel).annotations({
    description:
      "Channels the trigger posts in, decided from the note when it was saved. Empty means it messages its owner.",
  }),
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

export const GmailTriggerMailbox = Schema.Struct({
  id: Schema.NonEmptyTrimmedString,
  email: Schema.NonEmptyTrimmedString,
});

export const TriggerEvents = Schema.Struct({
  gmailMailbox: Schema.optional(GmailTriggerMailbox),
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

export const TriggerChannels = Schema.Struct({
  items: Schema.Array(TriggerChannel).pipe(
    Schema.maxItems(MAX_TRIGGER_CHANNELS)
  ),
});
