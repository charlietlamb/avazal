import {
  OutboxId,
  OutboxSource,
  OutboxStatus,
  SendFailure,
} from "@avazal/schema/outbox";
import { Schema } from "effect";
import { MailAccountId } from "./account";
import { OutgoingEmail } from "./outgoing";

export const OutboxEntry = Schema.Struct({
  id: OutboxId,
  organizationId: Schema.String,
  userId: Schema.String,
  accountId: MailAccountId,
  source: OutboxSource,
  sourceId: Schema.String,
  message: OutgoingEmail,
  status: OutboxStatus,
  sendAt: Schema.DateFromSelf,
  attempts: Schema.Int,
  claimedAt: Schema.NullOr(Schema.DateFromSelf),
  lastError: Schema.NullOr(SendFailure),
  providerMessageId: Schema.NullOr(Schema.String),
  providerThreadId: Schema.NullOr(Schema.String),
  settledAt: Schema.NullOr(Schema.DateFromSelf),
  createdAt: Schema.DateFromSelf,
  updatedAt: Schema.DateFromSelf,
});
export type OutboxEntry = typeof OutboxEntry.Type;

export type SettledStatus = Extract<
  OutboxStatus,
  "sent" | "failed" | "cancelled"
>;

export const isSettled = (status: OutboxStatus): status is SettledStatus =>
  status === "sent" || status === "failed" || status === "cancelled";

export const OutboxJob = Schema.TaggedStruct("DeliverOutbox", {
  outboxId: OutboxId,
});
export type OutboxJob = typeof OutboxJob.Type;

export class OutboxNotFound extends Schema.TaggedError<OutboxNotFound>()(
  "OutboxNotFound",
  {}
) {}

export class SourceBusy extends Schema.TaggedError<SourceBusy>()(
  "SourceBusy",
  {}
) {}

export class AlreadySent extends Schema.TaggedError<AlreadySent>()(
  "AlreadySent",
  { status: OutboxStatus }
) {}
