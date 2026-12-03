import { Schema } from "effect";
import { Presence } from "../chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "../ids";

export const HeartbeatRequest = Schema.Struct({
  workspaceIds: Schema.Array(ChatWorkspaceId),
  watching: Schema.Array(ExternalId).pipe(Schema.maxItems(50)),
});
export type HeartbeatRequest = typeof HeartbeatRequest.Type;

export const WorkspacePresences = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});
export type WorkspacePresences = typeof WorkspacePresences.Type;

export const HeartbeatResponse = Schema.Struct({
  workspaces: Schema.Array(WorkspacePresences),
});
export type HeartbeatResponse = typeof HeartbeatResponse.Type;

export const TypingRequest = Schema.Struct({
  conversationId: ConversationId,
  threadRootId: Schema.optional(SlackThreadRootId),
});
export type TypingRequest = typeof TypingRequest.Type;

export const SlackTypingSeen = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  channelId: ExternalId,
  threadRootId: Schema.optional(SlackThreadRootId),
  memberId: SlackMemberId,
});
export type SlackTypingSeen = typeof SlackTypingSeen.Type;

export const SlackReadMark = Schema.Struct(
  {
    type: Schema.Literal(
      "channel_marked",
      "group_marked",
      "im_marked",
      "mpim_marked",
      "thread_marked",
      "thread_subscribed",
      "thread_unsubscribed"
    ),
  },
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);
export type SlackReadMark = typeof SlackReadMark.Type;

export const SlackReadMarked = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  event: SlackReadMark,
});
export type SlackReadMarked = typeof SlackReadMarked.Type;

export const AGENT_STATUS_TEXT_MAX = 120;
export const AGENT_STATUS_MESSAGES_MAX = 10;
export const AGENT_STATUS_TTL_MS = 120_000;
export const AGENT_SESSION_TTL_MS = 3_600_000;

export const agentStatusTtl = (session: boolean) =>
  session ? AGENT_SESSION_TTL_MS : AGENT_STATUS_TTL_MS;

export const AgentStatusText = Schema.String.pipe(
  Schema.maxLength(AGENT_STATUS_TEXT_MAX)
);

export const AgentStatusMessages = Schema.Array(AgentStatusText).pipe(
  Schema.maxItems(AGENT_STATUS_MESSAGES_MAX)
);

export const SlackAgentStatusSeen = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  channelId: ExternalId,
  threadRootId: SlackThreadRootId,
  memberId: SlackMemberId,
  status: AgentStatusText,
  loadingMessages: AgentStatusMessages,
  displayName: Schema.optional(AgentStatusText),
  session: Schema.Boolean,
  eventAt: Schema.Number,
});
export type SlackAgentStatusSeen = typeof SlackAgentStatusSeen.Type;

export const ReadRequest = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
  threadRootId: Schema.optional(SlackThreadRootId),
  unread: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
export type ReadRequest = typeof ReadRequest.Type;

export const ReadAllRequest = Schema.Struct({ workspaceId: ChatWorkspaceId });
export const ReadAllResponse = Schema.Struct({
  conversationsFailed: Schema.optional(Schema.Literal(true)),
  threads: Schema.Array(
    Schema.Struct({
      conversationId: ExternalId,
      rootId: ExternalId,
      messageId: ExternalId,
    })
  ),
});
export type ReadAllResponse = typeof ReadAllResponse.Type;
