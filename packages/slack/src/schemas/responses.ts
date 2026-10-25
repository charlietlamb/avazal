import { Schema } from "effect";
import { SlackConversation } from "./conversation";
import { SlackFile } from "./file";
import { SlackMessage } from "./message";
import { SlackTeam } from "./team";
import { SlackUser } from "./user";

const ResponseMetadata = Schema.Struct({
  next_cursor: Schema.optional(Schema.String),
  messages: Schema.optional(Schema.Array(Schema.String)),
  warnings: Schema.optional(Schema.Array(Schema.String)),
});

export const Envelope = Schema.Struct({
  ok: Schema.Boolean,
  error: Schema.optional(Schema.String),
  needed: Schema.optional(Schema.String),
  response_metadata: Schema.optional(ResponseMetadata),
});

const paged = {
  response_metadata: Schema.optional(ResponseMetadata),
};

export const AuthTest = Schema.Struct({
  team_id: Schema.String,
  user_id: Schema.String,
  team: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
  enterprise_id: Schema.optional(Schema.String),
  bot_id: Schema.optional(Schema.String),
});
export type AuthTest = typeof AuthTest.Type;

export const TeamInfo = Schema.Struct({ team: SlackTeam });

export const UserInfo = Schema.Struct({ user: SlackUser });

export const UsersList = Schema.Struct({
  members: Schema.Array(SlackUser),
  ...paged,
});

export const ConversationsList = Schema.Struct({
  channels: Schema.Array(SlackConversation),
  ...paged,
});

export const ConversationInfo = Schema.Struct({
  channel: SlackConversation,
});

export const ConversationOpen = Schema.Struct({
  channel: Schema.Struct({ id: Schema.String }),
});

export const MessagePage = Schema.Struct({
  messages: Schema.Array(SlackMessage),
  has_more: Schema.optional(Schema.Boolean),
  ...paged,
});
export type MessagePage = typeof MessagePage.Type;

export const EmojiList = Schema.Struct({
  emoji: Schema.Record({ key: Schema.String, value: Schema.String }),
});

export const PostedMessage = Schema.Struct({
  channel: Schema.String,
  ts: Schema.String,
  message: SlackMessage,
});

export const UpdatedMessage = Schema.Struct({
  channel: Schema.String,
  ts: Schema.String,
  message: Schema.optional(SlackMessage),
});

export const ScheduledPost = Schema.Struct({
  channel: Schema.String,
  scheduled_message_id: Schema.String,
  post_at: Schema.Number,
});

export const ScheduledList = Schema.Struct({
  scheduled_messages: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      channel_id: Schema.String,
      post_at: Schema.Number,
      text: Schema.optionalWith(Schema.String, { default: () => "" }),
    })
  ),
  ...paged,
});

export const UploadTarget = Schema.Struct({
  upload_url: Schema.String,
  file_id: Schema.String,
});

export const CompletedUpload = Schema.Struct({
  files: Schema.Array(Schema.Struct({ id: Schema.String })),
});

export const FileInfo = Schema.Struct({ file: SlackFile });

export const Permalink = Schema.Struct({ permalink: Schema.String });

export const PresenceInfo = Schema.Struct({
  presence: Schema.String,
});

export const OAuthAccess = Schema.Struct({
  team: Schema.optional(
    Schema.Struct({ id: Schema.String, name: Schema.optional(Schema.String) })
  ),
  enterprise: Schema.optional(
    Schema.NullOr(Schema.Struct({ id: Schema.String }))
  ),
  authed_user: Schema.Struct({
    id: Schema.String,
    scope: Schema.optional(Schema.String),
    access_token: Schema.String,
    token_type: Schema.optional(Schema.String),
  }),
});
export type OAuthAccess = typeof OAuthAccess.Type;

export const ConnectionsOpen = Schema.Struct({ url: Schema.String });

export const Empty = Schema.Struct({});

export const ConversationMembers = Schema.Struct({
  members: Schema.Array(Schema.String),
  ...paged,
});

export const Usergroups = Schema.Struct({
  usergroups: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      handle: Schema.optionalWith(Schema.String, { default: () => "" }),
      name: Schema.optionalWith(Schema.String, { default: () => "" }),
      description: Schema.optional(Schema.String),
      users: Schema.optionalWith(Schema.Array(Schema.String), {
        default: () => [],
      }),
      date_delete: Schema.optional(Schema.Number),
    })
  ),
});

export const SearchPage = Schema.Struct({
  messages: Schema.Struct({
    matches: Schema.optionalWith(Schema.Array(Schema.Unknown), {
      default: () => [],
    }),
    paging: Schema.optional(
      Schema.Struct({
        page: Schema.optional(Schema.Number),
        pages: Schema.optional(Schema.Number),
      })
    ),
  }),
});

export const SearchMessages = Schema.Struct({
  messages: Schema.Struct({
    total: Schema.optionalWith(Schema.Number, { default: () => 0 }),
    matches: Schema.optionalWith(
      Schema.Array(
        Schema.Struct({
          ts: Schema.String,
          text: Schema.optionalWith(Schema.String, { default: () => "" }),
          user: Schema.optional(Schema.String),
          channel: Schema.Struct({ id: Schema.String }),
          permalink: Schema.optional(Schema.String),
        })
      ),
      { default: () => [] }
    ),
  }),
});
