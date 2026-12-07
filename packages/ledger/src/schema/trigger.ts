import { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import {
  TriggerName,
  TriggerPrompt,
} from "@avazal/triggers/schema/trigger-text";
import { Schema } from "effect";
import { PersonId, TriggerId, WorkId } from "./ids";

export const MAX_TRIGGERS = 100;

export const LedgerWhen = Schema.Struct({
  sources: Schema.Tuple(LedgerGithubWhen),
});
export type LedgerWhen = typeof LedgerWhen.Type;

export const LedgerTriggerDraft = Schema.Struct({
  name: TriggerName,
  scope: Schema.Literal("personal"),
  when: LedgerWhen,
  prompt: TriggerPrompt,
  routes: Schema.Tuple(Schema.TaggedStruct("Me", {})),
  origin: Schema.optional(Schema.Struct({ chainId: WorkId })),
}).annotations({
  identifier: "LedgerTriggerDraft",
  description:
    "A trigger's name, when and note. The note is sent to its owner when it fires.",
});
export type LedgerTriggerDraft = typeof LedgerTriggerDraft.Type;

export const LedgerTrigger = Schema.Struct({
  ...LedgerTriggerDraft.fields,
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
  family: Schema.Literal("deployments", "pullRequests"),
  value: Schema.String,
  label: Schema.String,
  types: Schema.Array(Schema.String),
  conditions: Schema.Array(
    Schema.Literal("repositories", "branches", "chain", "bots")
  ),
  ready: Schema.Boolean,
}).annotations({ identifier: "TriggerEvent" });
export type TriggerEvent = typeof TriggerEvent.Type;

export const TriggerEvents = Schema.Struct({
  items: Schema.Array(TriggerEvent),
});
