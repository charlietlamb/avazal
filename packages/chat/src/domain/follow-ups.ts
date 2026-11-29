import { ExternalId } from "@avazal/schema/chat/ids";
import { Schema } from "effect";

export const ChatFollowUp = Schema.Union(
  Schema.TaggedStruct("FetchReplies", {
    conversationId: ExternalId,
    rootId: ExternalId,
  }),
  Schema.TaggedStruct("FetchReactions", {
    conversationId: ExternalId,
    messageId: ExternalId,
  }),
  Schema.TaggedStruct("FetchConversation", { conversationId: ExternalId }),
  Schema.TaggedStruct("FetchRoster", { conversationId: ExternalId }),
  Schema.TaggedStruct("FetchFile", {
    fileId: ExternalId,
    editorId: Schema.optional(ExternalId),
  }),
  Schema.TaggedStruct("FetchUsergroups", {}),
  Schema.TaggedStruct("RefreshTeam", {}),
  Schema.TaggedStruct("ReconcileConversation", { conversationId: ExternalId }),
  Schema.TaggedStruct("ReconcileAll", {}),
  Schema.TaggedStruct("RevokeMembers", { memberIds: Schema.Array(ExternalId) }),
  Schema.TaggedStruct("Uninstalled", {})
);
export type ChatFollowUp = typeof ChatFollowUp.Type;
