import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { Presence } from "../chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";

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
  threadRootId: Schema.optional(ExternalId),
});
export type TypingRequest = typeof TypingRequest.Type;

export const SlackTypingSeen = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  channelId: ExternalId,
  threadRootId: Schema.optional(ExternalId),
  memberId: ExternalId,
});
export type SlackTypingSeen = typeof SlackTypingSeen.Type;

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
  threadRootId: ExternalId,
  memberId: ExternalId,
  status: AgentStatusText,
  loadingMessages: AgentStatusMessages,
  displayName: Schema.optional(AgentStatusText),
  session: Schema.Boolean,
  eventAt: Schema.Number,
});
export type SlackAgentStatusSeen = typeof SlackAgentStatusSeen.Type;

export const ReadRequest = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
  threadRootId: Schema.optional(ExternalId),
  unread: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
export type ReadRequest = typeof ReadRequest.Type;

export class RealtimeApi extends HttpApiGroup.make("realtime")
  .add(
    HttpApiEndpoint.post("heartbeat", "/v1/realtime/heartbeat")
      .setPayload(HeartbeatRequest)
      .addSuccess(HeartbeatResponse)
  )
  .add(
    HttpApiEndpoint.post("typing", "/v1/realtime/typing")
      .setPayload(TypingRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("slackTyping", "/v1/realtime/slack-typing")
      .setPayload(SlackTypingSeen)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("slackAgentStatus", "/v1/realtime/slack-agent-status")
      .setPayload(SlackAgentStatusSeen)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("read", "/v1/realtime/read")
      .setPayload(ReadRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
