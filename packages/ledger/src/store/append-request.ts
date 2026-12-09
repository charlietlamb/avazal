import { Schema } from "effect";
import { EventInput } from "../schema/envelope";
import { EventId, LogicalId, SourceId } from "../schema/ids";
import { Text } from "../schema/text";

export const AppendMode = Schema.Literal("live", "replay");
export type AppendMode = typeof AppendMode.Type;

export const RefTier = Schema.Literal("verified", "asserted");
export type RefTier = typeof RefTier.Type;

export const DeliveryLease = Schema.Struct({
  id: Text(96),
  token: Text(96),
});
export type DeliveryLease = typeof DeliveryLease.Type;

export const SlackTriggerMessage = Schema.Struct({
  bot: Schema.Boolean,
  blockText: Schema.String.pipe(Schema.maxLength(8000)),
});

export const AppendItem = Schema.Struct({
  slackTriggerMessage: Schema.optional(SlackTriggerMessage),
  delivery: Schema.optional(DeliveryLease),
  expects: Schema.optional(Schema.NullOr(EventId)),
  logicalId: Schema.optional(LogicalId),
  target: Schema.optional(Text(256).pipe(Schema.pattern(/^[^:\s]+$/))),
  event: EventInput,
  refTier: RefTier,
  basis: Text(96),
});
export type AppendItem = typeof AppendItem.Type;

const ReplayItem = Schema.Struct({
  ...AppendItem.fields,
  expects: Schema.NullOr(EventId),
});

const itemsOf = <A, I>(item: Schema.Schema<A, I>) =>
  Schema.Array(item).pipe(Schema.minItems(1), Schema.maxItems(100));

export const AppendRequest = Schema.Union(
  Schema.Struct({
    sourceId: SourceId,
    mode: Schema.Literal("live"),
    items: itemsOf(AppendItem),
  }),
  Schema.Struct({
    sourceId: SourceId,
    mode: Schema.Literal("replay"),
    items: itemsOf(ReplayItem),
  })
);
export type AppendRequest = typeof AppendRequest.Type;
