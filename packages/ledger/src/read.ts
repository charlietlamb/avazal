import { Schema } from "effect";
import {
  ActorKey,
  Basis,
  EventId,
  EventInput,
  EventType,
  LedgerEvent,
  PersonId,
  PersonSummary,
  RefTarget,
  SourceId,
  SubjectKey,
  Timestamp,
  text,
} from "./event";

const format = Schema.optional(Schema.Literal("concise", "detailed"));
const safeLimit = (max: number) => Schema.Int.pipe(Schema.between(1, max));
const page = {
  limit: Schema.optional(safeLimit(100)),
  cursor: Schema.optional(text(512)),
  format,
};
const range = {
  from: Schema.optional(Timestamp),
  to: Schema.optional(Timestamp),
};

export const PeopleQuery = Schema.Struct({ query: text(200) });
const PeopleMatch = Schema.extend(
  PersonSummary,
  Schema.Struct({
    match: Schema.Literal("exact", "candidates"),
  })
);
export const PeopleResult = Schema.Struct({
  items: Schema.Array(PeopleMatch).pipe(Schema.maxItems(5)),
  nextCursor: Schema.Null,
});
export const TimelineQuery = Schema.Struct({
  ...page,
  ...range,
  person: PersonId,
});
export const TimelineResult = Schema.Struct({
  items: Schema.Array(Schema.Struct({ ref: SubjectKey, latest: LedgerEvent })),
  nextCursor: Schema.NullOr(Schema.String),
});
export const SearchQuery = Schema.Struct({
  ...page,
  ...range,
  query: Schema.optional(text(512)),
  source: Schema.optional(SourceId),
  type: Schema.optional(EventType),
  typePrefix: Schema.optional(text(100).pipe(Schema.pattern(/^[a-z0-9_.-]+$/))),
  subject: Schema.optional(SubjectKey),
  actor: Schema.optional(ActorKey),
});
export const SearchResult = Schema.Struct({
  items: Schema.Array(LedgerEvent),
  nextCursor: Schema.NullOr(Schema.String),
});
export const ChainQuery = Schema.Struct({
  ref: RefTarget,
  format,
  depth: Schema.optional(Schema.Int.pipe(Schema.between(0, 6))),
  limit: Schema.optional(safeLimit(500)),
});
export const ChainResult = Schema.Struct({
  items: Schema.Array(LedgerEvent),
  refs: Schema.Array(
    Schema.Struct({
      from: EventId,
      to: EventId,
      rel: text(40),
      basis: Basis,
    })
  ),
  truncated: Schema.Boolean,
});
export const WriteQuery = Schema.Struct({
  sourceId: SourceId,
  events: Schema.Array(EventInput).pipe(
    Schema.minItems(1),
    Schema.maxItems(100)
  ),
});
export const WriteResult = Schema.Struct({
  items: Schema.Array(
    Schema.Union(
      Schema.Struct({
        status: Schema.Literal("created", "duplicate"),
        event: LedgerEvent,
      }),
      Schema.Struct({ status: Schema.Literal("rejected"), reason: text(200) })
    )
  ),
});
export type PageCursor = typeof PageCursor.Type;
export const PageCursor = Schema.Struct({
  occurredAt: Timestamp,
  id: EventId,
  asOfSeq: Schema.NonNegativeInt.pipe(
    Schema.lessThanOrEqualTo(Number.MAX_SAFE_INTEGER)
  ),
});
