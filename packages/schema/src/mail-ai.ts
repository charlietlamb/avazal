import { Schema } from "effect";

export const Probability = Schema.Number.pipe(
  Schema.between(0, 1),
  Schema.brand("Probability")
);
export type Probability = typeof Probability.Type;

export const Tab = Schema.Literal("needs_reply", "waiting", "updates", "other");
export type Tab = typeof Tab.Type;

export const StoredTab = Schema.Literal("needs_reply", "updates", "other");
export type StoredTab = typeof StoredTab.Type;

export const ClassificationSource = Schema.Literal("override", "rule", "jev");
export type ClassificationSource = typeof ClassificationSource.Type;

export const SenderOverride = Schema.Union(
  Schema.TaggedStruct("Move", { tab: StoredTab }),
  Schema.TaggedStruct("SkipInbox", {})
);
export type SenderOverride = typeof SenderOverride.Type;

export class Classification extends Schema.Class<Classification>(
  "Classification"
)({
  messageId: Schema.String,
  tab: StoredTab,
  source: ClassificationSource,
  fromPerson: Schema.NullOr(Probability),
  needsReply: Schema.NullOr(Probability),
}) {}

export const Waiting = Schema.Struct({
  since: Schema.Date,
  typicalReplyHours: Schema.NullOr(Schema.Number),
});
export type Waiting = typeof Waiting.Type;

export const ThreadRow = Schema.Struct({
  id: Schema.String,
  accountId: Schema.String,
  subject: Schema.String,
  snippet: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
  unread: Schema.Boolean,
  lastMessageAt: Schema.Date,
  tab: Tab,
  waiting: Schema.optional(Waiting),
});
export type ThreadRow = typeof ThreadRow.Type;

export const TabCounts = Schema.Struct({
  needs_reply: Schema.Number,
  waiting: Schema.Number,
  updates: Schema.Number,
  other: Schema.Number,
});
export type TabCounts = typeof TabCounts.Type;

export const ThreadMessage = Schema.Struct({
  id: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
  to: Schema.String,
  cc: Schema.String,
  sentAt: Schema.Date,
  text: Schema.String,
  fromOwner: Schema.Boolean,
});
export type ThreadMessage = typeof ThreadMessage.Type;

export const ThreadSender = Schema.Struct({
  email: Schema.String,
  override: Schema.NullOr(SenderOverride),
});
export type ThreadSender = typeof ThreadSender.Type;

export const ThreadDetail = Schema.Struct({
  thread: ThreadRow,
  sender: ThreadSender,
  messages: Schema.Array(ThreadMessage),
});
export type ThreadDetail = typeof ThreadDetail.Type;

export const SenderOverrideRequest = Schema.Struct({
  accountId: Schema.String,
  override: Schema.NullOr(SenderOverride),
});
export type SenderOverrideRequest = typeof SenderOverrideRequest.Type;
