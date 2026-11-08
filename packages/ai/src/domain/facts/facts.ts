import { Schema } from "effect";

export const Address = Schema.Struct({
  email: Schema.String,
  name: Schema.optional(Schema.String),
});
export type Address = typeof Address.Type;

const Relationship = Schema.Struct({
  isKnownContact: Schema.Boolean,
  senderReplyCount: Schema.Int.pipe(Schema.nonNegative()),
  userStartedThread: Schema.Boolean,
});

const EarlierMessage = Schema.Struct({
  fromOwner: Schema.Boolean,
  from: Schema.String,
  body: Schema.String,
});

const ThreadFacts = Schema.Struct({
  ownerSentLast: Schema.Boolean,
  earlier: Schema.Array(EarlierMessage),
});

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
