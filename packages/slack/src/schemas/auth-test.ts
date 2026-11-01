import { Schema } from "effect";

export const AuthTest = Schema.Struct({
  team_id: Schema.String,
  user_id: Schema.String,
  team: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  enterprise_id: Schema.optional(Schema.String),
  bot_id: Schema.optional(Schema.String),
});
export type AuthTest = typeof AuthTest.Type;
