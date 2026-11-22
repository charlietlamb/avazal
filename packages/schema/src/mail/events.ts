import { Schema } from "effect";
import { ThreadAction } from "./ai";
import { OutboxUpdate } from "./sending/outbox";

export const MailAccountId = Schema.TemplateLiteral(
  "macc_",
  Schema.String
).pipe(Schema.brand("MailAccountId"));
export type MailAccountId = typeof MailAccountId.Type;
export const toMailAccountId = Schema.decodeUnknownSync(MailAccountId);

export const MailMessageId = Schema.TemplateLiteral(
  "mmsg_",
  Schema.String
).pipe(Schema.brand("MailMessageId"));
export type MailMessageId = typeof MailMessageId.Type;
export const toMailMessageId = Schema.decodeUnknownSync(MailMessageId);

export const MailAccountStatusTag = Schema.Literal(
  "Connecting",
  "Backfilling",
  "Live",
  "Degraded",
  "ReauthRequired",
  "Disconnected"
);
export type MailAccountStatusTag = typeof MailAccountStatusTag.Type;

/* Keyed by MailAccountStatusTag in packages/mail transitions, so the two
   lists cannot drift. */
export const MailAccountStatus = Schema.Union(
  Schema.TaggedStruct("Connecting", {}),
  Schema.TaggedStruct("Backfilling", {}),
  Schema.TaggedStruct("Live", {}),
  Schema.TaggedStruct("Degraded", { reason: Schema.String }),
  Schema.TaggedStruct("ReauthRequired", {}),
  Schema.TaggedStruct("Disconnected", {})
);
export type MailAccountStatus = typeof MailAccountStatus.Type;

export const MAIL_EVENT_THREADS = 100;

const messageEvent = <Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, {
    accountId: MailAccountId,
    messageId: MailMessageId,
    threadId: Schema.optional(Schema.String),
  });

export const ThreadActionFailed = Schema.TaggedStruct("thread.action_failed", {
  accountId: MailAccountId,
  threadId: Schema.String,
  action: ThreadAction,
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
  ThreadActionFailed,
  Schema.TaggedStruct("mailbox.imported", {
    accountId: MailAccountId,
    count: Schema.Number,
  }),
  Schema.TaggedStruct("mailbox.relabeled", {
    accountId: MailAccountId,
    count: Schema.Number,
    threadIds: Schema.optional(Schema.Array(Schema.String)),
  }),
  Schema.TaggedStruct("mailbox.status_changed", {
    accountId: MailAccountId,
    status: MailAccountStatus,
  }),
  Schema.TaggedStruct("outbox.updated", {
    accountId: MailAccountId,
    outboxId: OutboxUpdate.fields.outboxId,
    status: OutboxUpdate.fields.status,
    sendAt: OutboxUpdate.fields.sendAt,
    attempts: OutboxUpdate.fields.attempts,
  })
);
export type MailEvent = typeof MailEvent.Type;
