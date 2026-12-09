import { Schema } from "effect";
import { Member, Presence, StoredChatEvent } from "./chat";
import {
  ChatWorkspaceId,
  ConversationId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "./ids";
import { ChatMessage } from "./messages/message";

export const ChatArrived = Schema.Struct({
  conversationId: ConversationId,
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
});
export type ChatArrived = typeof ChatArrived.Type;

export const ChatChangedFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  seq: Schema.Number,
  events: Schema.Array(StoredChatEvent),
  arrived: Schema.Array(ChatArrived),
});
export type ChatChangedFrame = typeof ChatChangedFrame.Type;

export const ChatPresenceFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});

export const ChatTypingFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(SlackThreadRootId),
  memberId: SlackMemberId,
});
export type ChatTypingFrame = typeof ChatTypingFrame.Type;

export const ChatAgentStatusFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: SlackThreadRootId,
  memberId: SlackMemberId,
  status: Schema.String,
  loadingMessages: Schema.Array(Schema.String),
  displayName: Schema.NullOr(Schema.String),
  session: Schema.Boolean,
  eventAt: Schema.Number,
});
export type ChatAgentStatusFrame = typeof ChatAgentStatusFrame.Type;

export const ChatLinearFrame = Schema.Struct({
  issueIds: Schema.Array(Schema.String),
});
export type ChatLinearFrame = typeof ChatLinearFrame.Type;

export const ChatAmbientFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  messageId: SlackMessageId,
});
export type ChatAmbientFrame = typeof ChatAmbientFrame.Type;

export const ChatCanvasFrame = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  fileId: Schema.String.pipe(Schema.brand("ExternalId")),
  memberId: Schema.NullOr(Schema.String.pipe(Schema.brand("ExternalId"))),
});
