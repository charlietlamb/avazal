import { Schema } from "effect";

export const SlackTeam = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  domain: Schema.optional(Schema.String),
  enterprise_id: Schema.optional(Schema.String),
  icon: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
});
export type SlackTeam = typeof SlackTeam.Type;
