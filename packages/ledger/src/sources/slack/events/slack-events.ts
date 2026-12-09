import { Schema } from "effect";

const maybe = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optionalWith(schema, { nullable: true });

export const SlackFile = Schema.Struct({
  id: maybe(Schema.String),
  name: maybe(Schema.String),
  title: maybe(Schema.String),
  permalink: maybe(Schema.String),
  url_private: maybe(Schema.String),
});
export type SlackFile = typeof SlackFile.Type;

export const SlackAttachment = Schema.Struct({
  author_name: maybe(Schema.String),
  title: maybe(Schema.String),
  title_link: maybe(Schema.String),
  from_url: maybe(Schema.String),
  original_url: maybe(Schema.String),
  service_name: maybe(Schema.String),
  text: maybe(Schema.String),
  pretext: maybe(Schema.String),
  fields: maybe(
    Schema.Array(
      Schema.Struct({
        title: maybe(Schema.String),
        value: maybe(Schema.String),
      })
    )
  ),
  blocks: maybe(Schema.Unknown),
  is_share: maybe(Schema.Boolean),
  author_id: maybe(Schema.String),
  channel_id: maybe(Schema.String),
  channel_name: maybe(Schema.String),
  ts: maybe(Schema.String),
  message_blocks: maybe(Schema.Unknown),
});
export type SlackAttachment = typeof SlackAttachment.Type;

const Edited = Schema.Struct({
  user: maybe(Schema.String),
  ts: Schema.String,
});

export const MessageCore = Schema.Struct({
  subtype: maybe(Schema.String),
  ts: Schema.String,
  thread_ts: maybe(Schema.String),
  user: maybe(Schema.String),
  bot_id: maybe(Schema.String),
  app_id: maybe(Schema.String),
  bot_profile: maybe(
    Schema.Struct({
      name: maybe(Schema.String),
      app_id: maybe(Schema.String),
      icons: maybe(Schema.Struct({ image_72: maybe(Schema.String) })),
    })
  ),
  text: maybe(Schema.String),
  blocks: maybe(Schema.Unknown),
  files: maybe(Schema.Array(SlackFile)),
  attachments: maybe(Schema.Array(SlackAttachment)),
  reply_count: maybe(Schema.Number),
  reply_users_count: maybe(Schema.Number),
  edited: maybe(Edited),
});
export type MessageCore = typeof MessageCore.Type;

const Message = Schema.Struct({
  type: Schema.Literal("message"),
  ...MessageCore.fields,
  channel: Schema.String,
  channel_type: maybe(Schema.String),
  is_ext_shared_channel: maybe(Schema.Boolean),
  event_ts: maybe(Schema.String),
  deleted_ts: maybe(Schema.String),
  message: maybe(MessageCore),
  previous_message: maybe(MessageCore),
});

const renameEvent = <const T extends string>(type: T) =>
  Schema.Struct({
    type: Schema.Literal(type),
    channel: Schema.Struct({ id: Schema.String, name: Schema.String }),
    event_ts: maybe(Schema.String),
  });

const channelEvent = <const T extends string>(type: T) =>
  Schema.Struct({
    type: Schema.Literal(type),
    channel: Schema.String,
    user: maybe(Schema.String),
    event_ts: maybe(Schema.String),
  });

const memberEvent = <const T extends string>(type: T) =>
  Schema.Struct({
    type: Schema.Literal(type),
    user: Schema.String,
    channel: Schema.String,
    channel_type: maybe(Schema.String),
    event_ts: maybe(Schema.String),
  });

const TokensRevoked = Schema.Struct({
  type: Schema.Literal("tokens_revoked"),
  tokens: Schema.Struct({
    oauth: maybe(Schema.Array(Schema.String)),
    bot: maybe(Schema.Array(Schema.String)),
  }),
});

const AppUninstalled = Schema.Struct({
  type: Schema.Literal("app_uninstalled"),
});

const AppMention = Schema.Struct({
  type: Schema.Literal("app_mention"),
  channel: Schema.String,
  user: maybe(Schema.String),
  ts: Schema.String,
  thread_ts: maybe(Schema.String),
  text: maybe(Schema.String),
  bot_id: maybe(Schema.String),
  subtype: maybe(Schema.String),
});

export const SlackEvent = Schema.Union(
  Message,
  renameEvent("channel_rename"),
  renameEvent("group_rename"),
  channelEvent("channel_archive"),
  channelEvent("group_archive"),
  channelEvent("channel_unarchive"),
  channelEvent("group_unarchive"),
  channelEvent("channel_deleted"),
  channelEvent("group_deleted"),
  channelEvent("channel_left"),
  channelEvent("group_left"),
  channelEvent("channel_shared"),
  memberEvent("member_joined_channel"),
  memberEvent("member_left_channel"),
  TokensRevoked,
  AppUninstalled,
  AppMention
);
export type SlackEvent = typeof SlackEvent.Type;

export const EventCallback = Schema.Struct({
  type: Schema.Literal("event_callback"),
  api_app_id: Schema.String,
  team_id: maybe(Schema.String),
  enterprise_id: maybe(Schema.String),
  event_id: Schema.String,
  event_time: Schema.Number,
  authorizations: maybe(
    Schema.Array(
      Schema.Struct({
        user_id: maybe(Schema.String),
        is_bot: maybe(Schema.Boolean),
      })
    )
  ),
  event: Schema.Unknown,
});
export type EventCallback = typeof EventCallback.Type;

const UrlVerification = Schema.Struct({
  type: Schema.Literal("url_verification"),
  challenge: Schema.String,
});

export const SlackEnvelope = Schema.parseJson(
  Schema.Union(UrlVerification, EventCallback)
);

export const decodeSlackEvent = Schema.decodeUnknownOption(SlackEvent);
