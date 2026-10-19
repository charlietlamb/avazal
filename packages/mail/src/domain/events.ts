import { OutboxId, OutboxStatus, SendFailure } from "@avazal/schema/outbox";
import { Schema } from "effect";
import { MailAccountId, MailAccountStatus } from "./account";

export const MailMessageId = Schema.TemplateLiteral(
  "mmsg_",
  Schema.String
).pipe(Schema.brand("MailMessageId"));
export type MailMessageId = typeof MailMessageId.Type;
export const toMailMessageId = Schema.decodeUnknownSync(MailMessageId);

const messageEvent = <Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, {
    accountId: MailAccountId,
    messageId: MailMessageId,
  });

export const MailEvent = Schema.Union(
  messageEvent("message.synced"),
  messageEvent("message.ready"),
  messageEvent("message.deleted"),
  messageEvent("message.classified"),
  Schema.TaggedStruct("draft.ready", {
    accountId: MailAccountId,
    threadId: Schema.String,
  }),
  Schema.TaggedStruct("draft.changed", {
    accountId: MailAccountId,
    threadId: Schema.String,
  }),
  Schema.TaggedStruct("thread.changed", {
    accountId: MailAccountId,
    threadId: Schema.String,
  }),
  Schema.TaggedStruct("mailbox.status_changed", {
    accountId: MailAccountId,
    status: MailAccountStatus,
  }),
  Schema.TaggedStruct("outbox.updated", {
    accountId: MailAccountId,
    outboxId: OutboxId,
    status: OutboxStatus,
    sendAt: Schema.Date,
    error: Schema.optional(SendFailure),
  })
);
export type MailEvent = typeof MailEvent.Type;
