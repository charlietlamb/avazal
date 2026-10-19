import { Schema } from "effect";

export const OutboxId = Schema.TemplateLiteral("mout_", Schema.String).pipe(
  Schema.brand("OutboxId")
);
export type OutboxId = typeof OutboxId.Type;

export const OutboxStatus = Schema.Literal(
  "scheduled",
  "sending",
  "sent",
  "failed",
  "cancelled"
);
export type OutboxStatus = typeof OutboxStatus.Type;

export const OutboxSource = Schema.Literal("compose", "draft");
export type OutboxSource = typeof OutboxSource.Type;

export const SendFailure = Schema.Union(
  Schema.TaggedStruct("ReconnectRequired", {}),
  Schema.TaggedStruct("RetriesExhausted", { reason: Schema.String }),
  Schema.TaggedStruct("Rejected", { reason: Schema.String })
);
export type SendFailure = typeof SendFailure.Type;

export const OutboxReceipt = Schema.Struct({
  outboxId: OutboxId,
  sendAt: Schema.Date,
  undoUntil: Schema.Date,
});
export type OutboxReceipt = typeof OutboxReceipt.Type;
