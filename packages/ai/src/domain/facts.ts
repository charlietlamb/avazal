import { Schema } from "effect";

export const Address = Schema.Struct({
  email: Schema.String,
  name: Schema.optional(Schema.String),
});
export type Address = typeof Address.Type;

export const Relationship = Schema.Struct({
  isKnownContact: Schema.Boolean,
  senderReplyCount: Schema.Int.pipe(Schema.nonNegative()),
  userStartedThread: Schema.Boolean,
});
export type Relationship = typeof Relationship.Type;

export const EarlierMessage = Schema.Struct({
  fromOwner: Schema.Boolean,
  from: Schema.String,
  body: Schema.String,
});
export type EarlierMessage = typeof EarlierMessage.Type;

export const ThreadFacts = Schema.Struct({
  ownerSentLast: Schema.Boolean,
  earlier: Schema.Array(EarlierMessage),
});
export type ThreadFacts = typeof ThreadFacts.Type;

export const MessageFacts = Schema.Struct({
  messageId: Schema.String,
  owner: Address,
  ownerAliases: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  from: Address,
  to: Schema.Array(Address),
  cc: Schema.Array(Address),
  subject: Schema.String,
  snippet: Schema.String,
  body: Schema.String,
  headers: Schema.Record({ key: Schema.String, value: Schema.String }),
  gmailLabels: Schema.Array(Schema.String),
  deliveryReport: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  relationship: Relationship,
  thread: ThreadFacts,
});
export type MessageFacts = typeof MessageFacts.Type;
