import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { PrefixedId } from "../../ids/prefixed-id";

export const OutboxId = PrefixedId(
  "mout_",
  "OutboxId",
  "Email waiting to send"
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

export const HeldReason = Schema.Literal("ownerReplied", "draftChanged");
export type HeldReason = typeof HeldReason.Type;

export const SendFailure = Schema.Union(
  Schema.TaggedStruct("Held", { reason: HeldReason }),
  Schema.TaggedStruct("ReconnectRequired", {}),
  Schema.TaggedStruct("RetriesExhausted", { reason: Schema.String }),
  Schema.TaggedStruct("Rejected", { reason: Schema.String })
);
export type SendFailure = typeof SendFailure.Type;

export const SendAccepted = Schema.Struct({
  outboxId: OutboxId,
  sendAt: Schema.Date,
  undoUntil: Schema.Date,
});
export type SendAccepted = typeof SendAccepted.Type;

export const OutboxUpdate = Schema.Struct({
  outboxId: OutboxId,
  status: OutboxStatus,
  sendAt: Schema.Date,
  attempts: Schema.Int,
  error: Schema.optional(SendFailure),
});
export type OutboxUpdate = typeof OutboxUpdate.Type;

export const SendOptions = Schema.Struct({
  sendAt: Schema.optional(Schema.Date),
});
export type SendOptions = typeof SendOptions.Type;

export const RescheduleRequest = Schema.Struct({ sendAt: Schema.Date });
export type RescheduleRequest = typeof RescheduleRequest.Type;

export const SendTimeProblem = Schema.Literal("past", "tooFar");
export type SendTimeProblem = typeof SendTimeProblem.Type;

export class InvalidSendTime extends Schema.TaggedError<InvalidSendTime>()(
  "InvalidSendTime",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "Pick a time in the next year",
    }),
    reason: SendTimeProblem,
  },
  HttpApiSchema.annotations({ status: 422 })
) {}
