import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { MailAccountId } from "@avazal/schema/mail/events";
import { Acknowledgement } from "@avazal/schema/mail/sending/deliverability";
import {
  OutboxId,
  OutboxSource,
  OutboxStatus,
  SendFailure,
  SendTimeProblem,
} from "@avazal/schema/mail/sending/outbox";
import { Duration, Option, Schema } from "effect";
import { OutgoingEmail } from "../mime/outgoing";

export const OutboxEntry = Schema.Struct({
  id: OutboxId,
  organizationId: Schema.String,
  userId: Schema.String,
  accountId: MailAccountId,
  source: OutboxSource,
  sourceId: Schema.String,
  message: OutgoingEmail,
  acknowledged: Schema.Array(Acknowledgement),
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

export class MailboxNeedsReconnect extends Schema.TaggedError<MailboxNeedsReconnect>()(
  "MailboxNeedsReconnect",
  {}
) {}

export class InvalidSendTime extends Schema.TaggedError<InvalidSendTime>()(
  "InvalidSendTime",
  { reason: SendTimeProblem }
) {}

const SCHEDULE_HORIZON = Duration.days(365);

export interface RecheckWindow {
  readonly recheckAfter: Duration.Duration;
  readonly undo: Duration.Duration;
}

export const needsRecheck = (
  entry: Pick<OutboxEntry, "attempts" | "createdAt" | "sendAt">,
  now: Date,
  window: RecheckWindow
) => {
  if (entry.attempts > 1) {
    return false;
  }
  const created = entry.createdAt.getTime();
  const scheduled =
    entry.sendAt.getTime() - created > Duration.toMillis(window.undo);
  const late = now.getTime() - created > Duration.toMillis(window.recheckAfter);
  return scheduled || late;
};

export const sendTimeProblem = (
  sendAt: Date,
  now: Date
): Option.Option<SendTimeProblem> => {
  const ahead = sendAt.getTime() - now.getTime();
  if (ahead < 0) {
    return Option.some("past");
  }
  return ahead > Duration.toMillis(SCHEDULE_HORIZON)
    ? Option.some("tooFar")
    : Option.none();
};

export const scheduledSend = (entry: OutboxEntry): ScheduledSend => ({
  id: entry.id,
  accountId: entry.accountId,
  source: entry.source,
  sourceId: entry.sourceId,
  status: entry.status,
  sendAt: entry.sendAt,
  subject: entry.message.subject,
  to: entry.message.to,
  body: entry.message.body.text,
  attachments: entry.message.attachments.map(
    ({ filename, contentType, size }) => ({ filename, contentType, size })
  ),
  error: entry.lastError,
});
