import { Schema } from "effect";

export const PushEnvelope = Schema.Struct({
  message: Schema.Struct({
    data: Schema.String,
    messageId: Schema.optional(Schema.String),
  }),
  subscription: Schema.optional(Schema.String),
});
