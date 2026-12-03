import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { SlackConversation } from "../conversation";
import { SlackMessage } from "../messages/message";
import { SlackUser } from "../user";

const SlackTs = Schema.String.pipe(Schema.pattern(/^\d+(\.\d+)?$/));

const eventTs = { event_ts: SlackTs };

export const MessageEvent = Schema.Struct({
  ...SlackMessage.fields,
  channel: ExternalId,
});

export const MessageEnvelope = Schema.Struct({
  subtype: Schema.optional(Schema.String),
  message: Schema.optional(Schema.Unknown),
});

export const MessageWrapperEvent = Schema.Struct({
  channel: ExternalId,
  message: SlackMessage,
  previous_message: Schema.optional(SlackMessage),
  event_ts: Schema.optional(SlackTs),
});

export const MessageDeletedEvent = Schema.Struct({
  channel: ExternalId,
  deleted_ts: ExternalId,
  ...eventTs,
});

export const ReactionEvent = Schema.Struct({
  ...eventTs,
  user: ExternalId,
  reaction: Schema.String,
  item: Schema.Struct({
    type: Schema.Literal("message"),
    channel: ExternalId,
    ts: ExternalId,
  }),
});

export const PinEvent = Schema.Struct({
  channel_id: ExternalId,
  item: Schema.Struct({
    type: Schema.Literal("message"),
    message: Schema.Struct({ ts: ExternalId }),
  }),
});

export const ConversationObjectEvent = Schema.Struct({
  channel: SlackConversation,
});

export const ImCreatedEvent = Schema.Struct({
  user: ExternalId,
  channel: SlackConversation,
  ...eventTs,
});

const ChannelRef = Schema.Union(
  ExternalId,
  Schema.Struct({ id: ExternalId }).pipe(
    Schema.transform(Schema.typeSchema(ExternalId), {
      strict: true,
      decode: (channel) => channel.id,
      encode: (id) => ({ id }),
    })
  )
);

export const ConversationRefEvent = Schema.Struct({ channel: ChannelRef });

export const ConversationLeftEvent = Schema.Struct({
  channel: ChannelRef,
  ...eventTs,
});

export const MemberConversationEvent = Schema.Struct({
  user: ExternalId,
  channel: ExternalId,
  ...eventTs,
});

export const FileRefEvent = Schema.Struct({
  file_id: ExternalId,
  user_id: Schema.optional(ExternalId),
});

export const HistoryChangedEvent = Schema.Struct({
  channel: Schema.optional(ExternalId),
});

const MessageTs = Schema.compose(SlackTs, ExternalId);

export const ConversationMarkedEvent = Schema.Struct({
  channel: ExternalId,
  ts: MessageTs,
});

const ThreadSubscriptionKey = Schema.Struct({
  channel: ExternalId,
  thread_ts: ExternalId,
});

export const ThreadMarkedEvent = Schema.Struct({
  subscription: Schema.Struct({
    ...ThreadSubscriptionKey.fields,
    last_read: MessageTs,
  }),
});

export const ThreadSubscriptionEvent = Schema.Struct({
  subscription: ThreadSubscriptionKey,
});

export const ChannelIdChangedEvent = Schema.Struct({
  old_channel_id: ExternalId,
  new_channel_id: ExternalId,
});

export const FileDeletedEvent = Schema.Struct({
  file_id: ExternalId,
  ...eventTs,
});

export const UserEvent = Schema.Struct({ user: SlackUser });

export const HuddleEvent = Schema.Struct({
  user: Schema.Struct({
    id: ExternalId,
    profile: Schema.optional(
      Schema.Struct({ huddle_state: Schema.optional(Schema.String) })
    ),
  }),
  ...eventTs,
});

export const DndStatus = Schema.Struct({
  dnd_enabled: Schema.optional(Schema.Boolean),
  next_dnd_start_ts: Schema.optional(Schema.Number),
  next_dnd_end_ts: Schema.optional(Schema.Number),
  snooze_enabled: Schema.optional(Schema.Boolean),
  snooze_endtime: Schema.optional(Schema.Number),
});
export type DndStatus = typeof DndStatus.Type;

export const DndEvent = Schema.Struct({
  user: ExternalId,
  dnd_status: DndStatus,
  event_ts: Schema.optional(SlackTs),
});

export const EmojiChangedEvent = Schema.Union(
  Schema.Struct({
    subtype: Schema.Literal("add"),
    name: Schema.String,
    value: Schema.String,
  }),
  Schema.Struct({
    subtype: Schema.Literal("remove"),
    names: Schema.Array(Schema.String),
  }),
  Schema.Struct({
    subtype: Schema.Literal("rename"),
    old_name: Schema.String,
    new_name: Schema.String,
    value: Schema.String,
  })
);

export const TokensRevokedEvent = Schema.Struct({
  tokens: Schema.Struct({
    oauth: Schema.optionalWith(Schema.Array(ExternalId), {
      default: () => [],
    }),
  }),
});

export const AppHomeOpenedEvent = Schema.Struct({
  user: ExternalId,
  channel: Schema.optional(Schema.String),
  tab: Schema.Literal("home", "messages"),
  event_ts: Schema.String,
});
