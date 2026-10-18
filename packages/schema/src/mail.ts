import { Schema } from "effect";

export const ThreadId = Schema.String.pipe(Schema.brand("ThreadId"));
export type ThreadId = typeof ThreadId.Type;

export const MessageId = Schema.String.pipe(Schema.brand("MessageId"));
export type MessageId = typeof MessageId.Type;

export const DraftId = Schema.String.pipe(Schema.brand("DraftId"));
export type DraftId = typeof DraftId.Type;

export const Contact = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
});
export type Contact = typeof Contact.Type;

export const Category = Schema.Literal(
  "investors",
  "customers",
  "intros",
  "updates"
);
export type Category = typeof Category.Type;

export const Triage = Schema.Literal("needs_reply", "waiting", "update");
export type Triage = typeof Triage.Type;

export const ThreadStatus = Schema.Union(
  Schema.TaggedStruct("inbox", {}),
  Schema.TaggedStruct("done", { at: Schema.DateTimeUtc }),
  Schema.TaggedStruct("reminder", { at: Schema.DateTimeUtc })
);
export type ThreadStatus = typeof ThreadStatus.Type;

export const AttachmentKind = Schema.Literal("pdf", "csv", "doc", "image");
export type AttachmentKind = typeof AttachmentKind.Type;

export const Attachment = Schema.Struct({
  name: Schema.String,
  kind: AttachmentKind,
  bytes: Schema.Number,
  detail: Schema.optional(Schema.String),
});
export type Attachment = typeof Attachment.Type;

export const Forwarded = Schema.Struct({
  from: Contact,
  sentAt: Schema.DateTimeUtc,
  body: Schema.Array(Schema.String),
});
export type Forwarded = typeof Forwarded.Type;

export const Message = Schema.Struct({
  id: MessageId,
  threadId: ThreadId,
  from: Contact,
  to: Schema.Array(Contact),
  cc: Schema.Array(Contact),
  sentAt: Schema.DateTimeUtc,
  snippet: Schema.String,
  body: Schema.Array(Schema.String),
  signature: Schema.optional(Schema.String),
  quoted: Schema.optional(Schema.Array(Schema.String)),
  forwarded: Schema.optional(Forwarded),
  attachments: Schema.Array(Attachment),
  read: Schema.Boolean,
});
export type Message = typeof Message.Type;

export const DraftKind = Schema.Literal("reply", "reply_all", "forward", "new");
export type DraftKind = typeof DraftKind.Type;

export const DraftStatus = Schema.Union(
  Schema.TaggedStruct("editing", {}),
  Schema.TaggedStruct("scheduled", { at: Schema.DateTimeUtc })
);
export type DraftStatus = typeof DraftStatus.Type;

export const Draft = Schema.Struct({
  id: DraftId,
  threadId: ThreadId,
  kind: DraftKind,
  to: Schema.Array(Contact),
  cc: Schema.Array(Contact),
  bcc: Schema.Array(Contact),
  bccNote: Schema.optional(Schema.String),
  subject: Schema.optional(Schema.String),
  body: Schema.String,
  basedOn: Schema.NullOr(MessageId),
  status: DraftStatus,
});
export type Draft = typeof Draft.Type;

export const DraftRevision = Schema.Struct({
  body: Schema.String,
  basedOn: MessageId,
});
export type DraftRevision = typeof DraftRevision.Type;

export const FollowUp = Schema.Struct({
  sendAt: Schema.DateTimeUtc,
  body: Schema.String,
  condition: Schema.Literal("if_no_reply"),
});
export type FollowUp = typeof FollowUp.Type;

export const Waiting = Schema.Struct({
  since: Schema.DateTimeUtc,
  typicalReply: Schema.optional(Schema.String),
});
export type Waiting = typeof Waiting.Type;

export const KeyFact = Schema.Struct({
  label: Schema.String,
  value: Schema.String,
});
export type KeyFact = typeof KeyFact.Type;

export const Thread = Schema.Struct({
  id: ThreadId,
  subject: Schema.String,
  category: Schema.optional(Category),
  triage: Triage,
  status: ThreadStatus,
  participants: Schema.Array(Contact),
  messages: Schema.Array(Message),
  draft: Schema.optional(Draft),
  revision: Schema.optional(DraftRevision),
  followUp: Schema.optional(FollowUp),
  waiting: Schema.optional(Waiting),
  keyFacts: Schema.optional(Schema.Array(KeyFact)),
  skipSuggestion: Schema.optional(Schema.String),
});
export type Thread = typeof Thread.Type;

export const MessageSynced = Schema.Struct({
  type: Schema.Literal("message.synced"),
  message: Message,
});
export type MessageSynced = typeof MessageSynced.Type;

export const MessageReady = Schema.Struct({
  type: Schema.Literal("message.ready"),
  threadId: ThreadId,
  messageId: MessageId,
  triage: Triage,
  category: Category,
  draft: Schema.optional(Draft),
});
export type MessageReady = typeof MessageReady.Type;

export const MailEvent = Schema.Union(MessageSynced, MessageReady);
export type MailEvent = typeof MailEvent.Type;
