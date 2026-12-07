import { Schema } from "effect";

export const WebhookSender = Schema.Struct({
  domain: Schema.String,
  name: Schema.optional(Schema.String),
  logo: Schema.optional(Schema.String),
});
export type WebhookSender = typeof WebhookSender.Type;
