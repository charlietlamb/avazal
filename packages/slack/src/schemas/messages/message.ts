import { Schema } from "effect";
import { SlackAttachment } from "./attachments";
import { SlackFile } from "./file";

const SlackReaction = Schema.Struct({
  name: Schema.String,
  count: Schema.Number,
  users: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  url: Schema.optional(Schema.String),
});

export const SlackBotProfile = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  app_id: Schema.optional(Schema.String),
  team_id: Schema.optional(Schema.String),
  icons: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.String })
  ),
  deleted: Schema.optional(Schema.Boolean),
});
export type SlackBotProfile = typeof SlackBotProfile.Type;

export const SlackMessage = Schema.Struct({
  type: Schema.optional(Schema.String),
  subtype: Schema.optional(Schema.String),
  ts: Schema.String,
  client_msg_id: Schema.optional(Schema.String),
  user: Schema.optional(Schema.String),
  bot_id: Schema.optional(Schema.String),
  display_as_bot: Schema.optional(Schema.Boolean),
  app_id: Schema.optional(Schema.String),
  bot_profile: Schema.optional(SlackBotProfile),
  root: Schema.optional(
    Schema.Struct({ bot_profile: Schema.optional(SlackBotProfile) })
  ),
  username: Schema.optional(Schema.String),
  icons: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.String })
  ),
  team: Schema.optional(Schema.String),
  user_team: Schema.optional(Schema.String),
  source_team: Schema.optional(Schema.String),
  text: Schema.optionalWith(Schema.String, { default: () => "" }),
  blocks: Schema.optionalWith(Schema.Array(Schema.Unknown), {
    default: () => [],
  }),
  attachments: Schema.optionalWith(Schema.Array(SlackAttachment), {
    default: () => [],
  }),
  files: Schema.optionalWith(Schema.Array(SlackFile), { default: () => [] }),
  upload: Schema.optional(Schema.Boolean),
  thread_ts: Schema.optional(Schema.String),
  parent_user_id: Schema.optional(Schema.String),
  reply_count: Schema.optional(Schema.Number),
  reply_users: Schema.optional(Schema.Array(Schema.String)),
  reply_users_count: Schema.optional(Schema.Number),
  latest_reply: Schema.optional(Schema.String),
  metadata: Schema.optional(
    Schema.Struct({
      event_type: Schema.String,
      event_payload: Schema.optional(
        Schema.Record({ key: Schema.String, value: Schema.Unknown })
      ),
    })
  ),
  subscribed: Schema.optional(Schema.Boolean),
  last_read: Schema.optional(Schema.String),
  is_locked: Schema.optional(Schema.Boolean),
  edited: Schema.optional(
    Schema.Struct({ user: Schema.optional(Schema.String), ts: Schema.String })
  ),
  reactions: Schema.optionalWith(Schema.Array(SlackReaction), {
    default: () => [],
  }),
  pinned_to: Schema.optional(Schema.Array(Schema.String)),
  inviter: Schema.optional(Schema.String),
  topic: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  old_name: Schema.optional(Schema.String),
  hidden: Schema.optional(Schema.Boolean),
  room: Schema.optional(Schema.Unknown),
});
export type SlackMessage = typeof SlackMessage.Type;
