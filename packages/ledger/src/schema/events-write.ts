import { Schema } from "effect";
import { EventInput } from "./envelope";
import { LedgerEvent } from "./ledger-event";

export const RejectReason = Schema.Literal(
  "conflict",
  "future",
  "source_disabled",
  "erased",
  "reserved",
  "lease_lost",
  "quarantined"
);
export type RejectReason = typeof RejectReason.Type;

export const EventsWriteRequest = Schema.Struct({
  events: Schema.Array(EventInput).pipe(
    Schema.minItems(1),
    Schema.maxItems(100)
  ),
});
export type EventsWriteRequest = typeof EventsWriteRequest.Type;

export const WriteItem = Schema.Union(
  Schema.TaggedStruct("created", { event: LedgerEvent }),
  Schema.TaggedStruct("duplicate", { event: LedgerEvent }),
  Schema.TaggedStruct("rejected", { reason: RejectReason })
);
export type WriteItem = typeof WriteItem.Type;

export const EventsWriteResult = Schema.Struct({
  items: Schema.Array(WriteItem).pipe(Schema.maxItems(100)),
});
export type EventsWriteResult = typeof EventsWriteResult.Type;
