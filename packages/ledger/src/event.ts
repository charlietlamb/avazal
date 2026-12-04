import { Schema } from "effect";

export const text = (max: number) =>
  Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

export const EventType = text(100).pipe(
  Schema.pattern(/^[a-z0-9-]+(\.[a-z0-9_-]+)+$/)
);
export const SubjectKey = text(512).pipe(Schema.pattern(/^[a-z0-9-]+:\S+$/));
export const ActorKey = text(256).pipe(
  Schema.pattern(/^[a-z0-9-]+:[a-z_]+:\S+$/)
);
export const EventId = Schema.String.pipe(Schema.pattern(/^evt_[0-9a-z]{26}$/));
export const SourceId = text(96).pipe(Schema.pattern(/^src_[a-z0-9_-]+$/));
export const PersonId = text(96).pipe(Schema.pattern(/^per_[a-z0-9_-]+$/));
export const Timestamp = Schema.String.pipe(
  Schema.pattern(/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/),
  Schema.filter(
    (value) => {
      const seconds = value.slice(0, 19);
      const instant = new Date(`${seconds}Z`);
      return (
        Number.isFinite(instant.getTime()) &&
        instant.toISOString().startsWith(seconds)
      );
    },
    { message: () => "Expected a valid UTC calendar date and time" }
  )
);
export const Basis = Schema.Literal("asserted", "derived", "verified");
export const RefTarget = Schema.Union(EventId, SubjectKey);
export const Ref = Schema.Struct({ to: RefTarget, rel: text(40) });
const fields = {
  type: EventType,
  subject: SubjectKey,
  title: text(300),
  occurredAt: Schema.optional(Timestamp),
  actor: Schema.optional(ActorKey),
  refs: Schema.optional(Schema.Array(Ref).pipe(Schema.maxItems(50))),
  text: Schema.optional(text(65_536)),
  url: Schema.optional(text(2048)),
  data: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
  idempotencyKey: Schema.optional(text(200)),
};

export const EventInput = Schema.Struct(fields);
export type EventInput = typeof EventInput.Type;
export const PersonSummary = Schema.Struct({ id: PersonId, name: text(200) });
export const LedgerEvent = Schema.Struct({
  ...fields,
  id: EventId,
  seq: Schema.NonNegativeInt.pipe(
    Schema.lessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
  ),
  occurredAt: Timestamp,
  organizationId: text(96),
  sourceId: SourceId,
  receivedAt: Timestamp,
  timeSource: Schema.Literal("occurred", "received"),
  dedupeKey: text(256),
  person: Schema.optional(PersonSummary),
});
export type LedgerEvent = typeof LedgerEvent.Type;
