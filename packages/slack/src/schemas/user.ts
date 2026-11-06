import { Schema } from "effect";

const SlackProfile = Schema.Struct({
  display_name: Schema.optional(Schema.String),
  real_name: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  email: Schema.optional(Schema.String),
  image_24: Schema.optional(Schema.String),
  image_32: Schema.optional(Schema.String),
  image_48: Schema.optional(Schema.String),
  image_72: Schema.optional(Schema.String),
  image_192: Schema.optional(Schema.String),
  image_512: Schema.optional(Schema.String),
  image_1024: Schema.optional(Schema.String),
  image_original: Schema.optional(Schema.String),
  status_text: Schema.optional(Schema.String),
  status_emoji: Schema.optional(Schema.String),
  status_expiration: Schema.optional(Schema.Number),
  pronouns: Schema.optional(Schema.String),
  team: Schema.optional(Schema.String),
  fields: Schema.optional(
    Schema.NullOr(
      Schema.Record({
        key: Schema.String,
        value: Schema.Struct({
          value: Schema.optional(Schema.String),
          alt: Schema.optional(Schema.String),
          label: Schema.optional(Schema.String),
        }),
      })
    )
  ),
});

export const SlackUser = Schema.Struct({
  id: Schema.String,
  team_id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  real_name: Schema.optional(Schema.String),
  deleted: Schema.optional(Schema.Boolean),
  tz: Schema.optional(Schema.String),
  is_bot: Schema.optional(Schema.Boolean),
  is_app_user: Schema.optional(Schema.Boolean),
  agent_status: Schema.optional(Schema.String),
  is_admin: Schema.optional(Schema.Boolean),
  is_owner: Schema.optional(Schema.Boolean),
  is_restricted: Schema.optional(Schema.Boolean),
  is_ultra_restricted: Schema.optional(Schema.Boolean),
  profile: Schema.optionalWith(SlackProfile, { default: () => ({}) }),
});
export type SlackUser = typeof SlackUser.Type;
