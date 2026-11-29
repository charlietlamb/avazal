import { Presence } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Schema } from "effect";

export const CHAT_REALTIME_CHANNEL = "chat_realtime";

const PresenceSignal = Schema.TaggedStruct("Presence", {
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});

const TypingSignal = Schema.TaggedStruct("Typing", {
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: Schema.optional(ExternalId),
  memberId: ExternalId,
});

const AgentStatusSignal = Schema.TaggedStruct("AgentStatus", {
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: ExternalId,
  memberId: ExternalId,
  status: Schema.String,
  loadingMessages: Schema.Array(Schema.String),
  displayName: Schema.optional(Schema.String),
  session: Schema.Boolean,
  eventAt: Schema.Number,
});

const CanvasActivitySignal = Schema.TaggedStruct("CanvasActivity", {
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  memberId: Schema.optional(ExternalId),
});

const LinearChangedSignal = Schema.TaggedStruct("LinearChanged", {
  issueIds: Schema.Array(Schema.String),
});

const AmbientChangedSignal = Schema.TaggedStruct("AmbientChanged", {
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  messageId: ExternalId,
});

export const RealtimeSignal = Schema.Union(
  PresenceSignal,
  TypingSignal,
  AgentStatusSignal,
  CanvasActivitySignal,
  LinearChangedSignal,
  AmbientChangedSignal
);
export type RealtimeSignal = typeof RealtimeSignal.Type;

export const RealtimeNotice = Schema.parseJson(
  Schema.Struct({
    organizationId: Schema.String,
    signal: RealtimeSignal,
  })
);
export type RealtimeNotice = typeof RealtimeNotice.Type;

export const ChatEventsNotice = Schema.parseJson(
  Schema.Struct({
    workspaceId: ChatWorkspaceId,
    organizationId: Schema.String,
    seq: Schema.Number,
  })
);
export type ChatEventsNotice = typeof ChatEventsNotice.Type;
