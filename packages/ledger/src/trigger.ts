import { Schema } from "effect";
import { EventId, PersonId, SourceId, SubjectKey, text } from "./event";

export const deployType = "github.deployment.succeeded";

export const DeployMatch = Schema.Struct({
  sessionId: EventId,
  ticketId: EventId,
  tokenCostUsd: Schema.NullOr(Schema.Number),
});

const TriggerId = text(96).pipe(Schema.pattern(/^trg_[a-z0-9_-]+$/));
const fields = {
  name: text(200),
  enabled: Schema.Boolean,
  match: Schema.Struct({
    source: Schema.optional(SourceId),
    type: Schema.optional(text(100)),
    subject: Schema.optional(SubjectKey),
    person: Schema.optional(PersonId),
    chain: Schema.optional(Schema.Literal("p0-agent-deploy")),
  }),
  prompt: Schema.optional(text(4096)),
  action: Schema.Union(
    Schema.Struct({
      kind: Schema.Literal("agent"),
      harness: text(40),
      model: text(100),
    }),
    Schema.Struct({ kind: Schema.Literal("webhook"), url: text(2048) })
  ),
};
const TriggerInput = Schema.Struct(fields);
export const LedgerTrigger = Schema.Struct({ id: TriggerId, ...fields });
export const TriggerListQuery = Schema.Struct({ op: Schema.Literal("list") });
export const TriggerCreateQuery = Schema.Struct({
  op: Schema.Literal("create"),
  trigger: TriggerInput,
});
export const TriggerUpdateQuery = Schema.Struct({
  op: Schema.Literal("update"),
  trigger: LedgerTrigger,
});
export const TriggerDeleteQuery = Schema.Struct({
  op: Schema.Literal("delete"),
  id: TriggerId,
});
export const TriggerQuery = Schema.Union(
  TriggerListQuery,
  TriggerCreateQuery,
  TriggerUpdateQuery,
  TriggerDeleteQuery
);
export const TriggerResult = Schema.Struct({
  items: Schema.Array(LedgerTrigger),
  nextCursor: Schema.Null,
});
