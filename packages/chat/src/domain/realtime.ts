import { Presence } from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Schema } from "effect";

export const CHAT_REALTIME_CHANNEL = "chat_realtime";

export const PresenceSignal = Schema.TaggedStruct("Presence", {
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});
export type PresenceSignal = typeof PresenceSignal.Type;

export const TypingSignal = Schema.TaggedStruct("Typing", {
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: Schema.optional(ExternalId),
  memberId: ExternalId,
});
export type TypingSignal = typeof TypingSignal.Type;

export const RealtimeSignal = Schema.Union(PresenceSignal, TypingSignal);
export type RealtimeSignal = typeof RealtimeSignal.Type;

export const RealtimeNotice = Schema.parseJson(
  Schema.Struct({
    organizationId: Schema.String,
    signal: RealtimeSignal,
  })
);
export type RealtimeNotice = typeof RealtimeNotice.Type;
