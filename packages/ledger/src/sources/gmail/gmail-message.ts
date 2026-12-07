import { Schema } from "effect";

export const MailAddress = Schema.Struct({
  email: Schema.String,
  name: Schema.optional(Schema.String),
});
export type MailAddress = typeof MailAddress.Type;

const Addresses = Schema.Array(MailAddress);

const MessageCore = {
  id: Schema.String,
  threadId: Schema.String,
  rootId: Schema.String,
  from: MailAddress,
  to: Addresses,
  cc: Addresses,
  subject: Schema.String,
  labels: Schema.Array(Schema.String),
  sentAt: Schema.String,
  url: Schema.optional(Schema.String),
};

export const FeedMessage = Schema.Struct({
  ...MessageCore,
  body: Schema.String,
  headers: Schema.Record({ key: Schema.String, value: Schema.String }),
});
export type FeedMessage = typeof FeedMessage.Type;

export const GmailDelivery = Schema.Struct({
  ...MessageCore,
  owner: Schema.String,
  text: Schema.String,
});
export type GmailDelivery = typeof GmailDelivery.Type;

export const decodeGmailDelivery = Schema.decodeUnknown(GmailDelivery);
export const encodeGmailDelivery = Schema.encodeSync(
  Schema.parseJson(GmailDelivery)
);
