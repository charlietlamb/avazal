import { Schema } from "effect";
import { EventInput } from "../schema/envelope";
import { EventId, LogicalId, SourceId } from "../schema/ids";
import { Text } from "../schema/text";

export const AppendMode = Schema.Literal("live", "replay");
export type AppendMode = typeof AppendMode.Type;

export const RefTier = Schema.Literal("verified", "asserted");
export type RefTier = typeof RefTier.Type;

export const AppendItem = Schema.Struct({
  deliveryId: Schema.optional(Text(96)),
  expects: Schema.optional(Schema.NullOr(EventId)),
  logicalId: Schema.optional(LogicalId),
  target: Schema.optional(Text(256).pipe(Schema.pattern(/^[^:\s]+$/))),
  event: EventInput,
  refTier: RefTier,
  basis: Text(96),
});
export type AppendItem = typeof AppendItem.Type;

export const AppendRequest = Schema.Struct({
  sourceId: SourceId,
  mode: AppendMode,
  items: Schema.Array(AppendItem).pipe(
    Schema.minItems(1),
    Schema.maxItems(100)
  ),
});
export type AppendRequest = typeof AppendRequest.Type;
