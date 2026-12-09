import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ComposeDraft, ThreadDraft } from "../ai";
import { ReceivedAttachment } from "../content/attachment";
import {
  OutboxId,
  OutboxSource,
  OutboxStatus,
  SendFailure,
} from "../sending/outbox";
import { Recipient } from "../sending/recipient";
import { MailAccountWireId } from "../wire-ids";

export const ScheduledSend = Schema.Struct({
  id: OutboxId,
  accountId: MailAccountWireId.annotations({
    description: "The mailbox sending the email, an id from mailboxes_list.",
  }),
  source: OutboxSource,
  sourceId: Schema.String.annotations({
    description: "The draft or thread the email was scheduled from.",
  }),
  status: OutboxStatus,
  sendAt: Schema.Date,
  subject: Schema.String,
  to: Schema.Array(Recipient),
  body: Schema.String,
  attachments: Schema.optionalWith(Schema.Array(ReceivedAttachment), {
    default: () => [],
  }),
  error: Schema.NullOr(SendFailure),
}).annotations({
  identifier: "ScheduledSend",
  description: "An email waiting in the outbox to send at a set time.",
});
export type ScheduledSend = typeof ScheduledSend.Type;

export const RestoredDraft = Schema.Union(
  Schema.Struct({
    source: Schema.Literal("compose"),
    draft: ComposeDraft,
  }),
  Schema.Struct({
    source: Schema.Literal("draft"),
    threadId: Schema.String.annotations({
      description: "The email thread the restored reply draft is on.",
    }),
    draft: ThreadDraft,
  })
);
export type RestoredDraft = typeof RestoredDraft.Type;

export class AlreadySent extends Schema.TaggedError<AlreadySent>()(
  "AlreadySent",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "This email already left the outbox",
    }),
    status: OutboxStatus,
  },
  HttpApiSchema.annotations({ status: 409 })
) {}
