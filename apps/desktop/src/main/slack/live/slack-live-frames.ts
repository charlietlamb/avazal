import {
  AGENT_STATUS_MESSAGES_MAX,
  AGENT_STATUS_TEXT_MAX,
  agentStatusTtl,
  type SlackAgentStatusSeen,
  SlackReadMark,
} from "@avazal/schema/chat/api/realtime";
import type { SlackConnectionRef } from "@avazal/schema/chat/connections/connection-ref";
import { SlackMessage } from "@avazal/slack/schemas/messages/message";
import { Schema } from "effect";

const MS_PER_SECOND = 1000;

export const UserTyping = Schema.Struct({
  type: Schema.Literal("user_typing"),
  channel: Schema.String,
  user: Schema.String,
  thread_ts: Schema.optional(Schema.String),
});
export type UserTyping = typeof UserTyping.Type;

const AiAssistantStatus = Schema.Struct({
  type: Schema.Literal("ai_assistant_status"),
  channel_id: Schema.String,
  status: Schema.String,
  bot_user_id: Schema.String,
  thread_ts: Schema.String,
  event_ts: Schema.String,
  loading_messages: Schema.optional(Schema.Array(Schema.String)),
  username: Schema.optional(Schema.String),
  is_using_sessions: Schema.optional(Schema.Boolean),
});
export type AiAssistantStatus = typeof AiAssistantStatus.Type;

const Goodbye = Schema.Struct({ type: Schema.Literal("goodbye") });

/* Mute, follow and saved changes made anywhere refresh the snapshots straight away. */
const StateChanged = Schema.Union(
  Schema.Struct({
    type: Schema.Literal("pref_change"),
    name: Schema.Literal("all_notifications_prefs"),
  }),
  Schema.Struct({
    type: Schema.Literal(
      "thread_subscribed",
      "thread_unsubscribed",
      "saved_added",
      "saved_updated",
      "saved_deleted"
    ),
  })
);

const DraftChanged = Schema.Struct({
  type: Schema.Literal("draft_create", "draft_update", "draft_delete"),
});

const EphemeralMessage = Schema.Struct({
  ...SlackMessage.fields,
  is_ephemeral: Schema.Literal(true),
});

/* Ephemeral messages never reach history; the live socket is the only place they arrive, change and go. */
export const EphemeralChanged = Schema.Union(
  Schema.Struct({
    ...EphemeralMessage.fields,
    type: Schema.Literal("message"),
    channel: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal("message"),
    subtype: Schema.Literal("message_changed"),
    channel: Schema.String,
    message: EphemeralMessage,
  }),
  Schema.Struct({
    type: Schema.Literal("message"),
    subtype: Schema.Literal("message_deleted"),
    channel: Schema.String,
    deleted_ts: Schema.String,
  })
);
export type EphemeralChanged = typeof EphemeralChanged.Type;

const Frame = Schema.Union(
  SlackReadMark,
  UserTyping,
  AiAssistantStatus,
  Goodbye,
  StateChanged,
  DraftChanged,
  EphemeralChanged
);
export type LiveFrame = typeof Frame.Type;

export const decodeFrame = Schema.decodeUnknownOption(Schema.parseJson(Frame));

const bounded = (text: string) => text.slice(0, AGENT_STATUS_TEXT_MAX);

const eventAt = (frame: AiAssistantStatus) =>
  Math.round(Number(frame.event_ts) * MS_PER_SECOND);

export const agentStatusIsLive = (frame: AiAssistantStatus, now: number) =>
  now - eventAt(frame) < agentStatusTtl(frame.is_using_sessions === true);

export const agentStatusSeen = (
  workspaceId: SlackConnectionRef["workspaceId"],
  frame: AiAssistantStatus
): typeof SlackAgentStatusSeen.Encoded => ({
  workspaceId,
  channelId: frame.channel_id,
  threadRootId: frame.thread_ts,
  memberId: frame.bot_user_id,
  status: bounded(frame.status),
  loadingMessages: (frame.loading_messages ?? [])
    .slice(0, AGENT_STATUS_MESSAGES_MAX)
    .map(bounded),
  ...(frame.username === undefined
    ? {}
    : { displayName: bounded(frame.username) }),
  session: frame.is_using_sessions === true,
  eventAt: eventAt(frame),
});
