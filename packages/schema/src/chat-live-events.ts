import { Schema } from "effect";
import { Presence } from "./chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "./chat-ids";

export const ChatChangedFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  seq: Schema.Number,
});

export const ChatPresenceFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});

export const ChatTypingFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
  memberId: ExternalId,
});
export type ChatTypingFrame = typeof ChatTypingFrame.Type;

export const ChatAgentStatusFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: ExternalId,
  memberId: ExternalId,
  status: Schema.String,
  loadingMessages: Schema.Array(Schema.String),
  displayName: Schema.NullOr(Schema.String),
  session: Schema.Boolean,
  eventAt: Schema.Number,
});
export type ChatAgentStatusFrame = typeof ChatAgentStatusFrame.Type;

export const ChatCanvasFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  fileId: Schema.String,
  memberId: Schema.NullOr(Schema.String),
});
