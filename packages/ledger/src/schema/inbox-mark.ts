import { MarkFields, untilIffSnoozed } from "@avazal/asks/mark";
import { Schema } from "effect";
import { AskId } from "./ids";
import { QueryTime } from "./query-time";

export const MAX_SEEN_ASKS = 100;

export const InboxDone = Schema.Struct({});
export type InboxDone = typeof InboxDone.Type;

export const InboxSeen = Schema.Struct({
  asks: Schema.Array(AskId).pipe(
    Schema.minItems(1),
    Schema.maxItems(MAX_SEEN_ASKS)
  ),
});
export type InboxSeen = typeof InboxSeen.Type;

const ExistingMark = Schema.Struct({
  ask: AskId,
  ...MarkFields,
  until: Schema.optional(QueryTime),
}).pipe(Schema.filter(untilIffSnoozed));
export const InboxMarkInput = Schema.Union(
  ExistingMark,
  Schema.Struct({
    ask: AskId,
    mark: Schema.Literal("kept"),
    keptSeq: Schema.NonNegativeInt,
  })
);
export type InboxMarkInput = typeof InboxMarkInput.Type;
