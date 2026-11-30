import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Schema } from "effect";
import { ChatFollowUp } from "./follow-ups";

export const ChatJob = Schema.Union(
  Schema.TaggedStruct("ChatIngest", {
    workspaceId: ChatWorkspaceId,
    provider: ChatProviderId,
    deliveryId: Schema.String,
    sealedPayload: Schema.String,
  }),
  Schema.TaggedStruct("ChatFollowUps", {
    workspaceId: ChatWorkspaceId,
    followUps: Schema.Array(ChatFollowUp),
  }),
  Schema.TaggedStruct("ChatWorkspaceSync", {
    workspaceId: ChatWorkspaceId,
    accountId: Schema.optional(ChatAccountId),
    membersCursor: Schema.optional(Schema.String),
  }),
  Schema.TaggedStruct("ChatBackfill", {
    workspaceId: ChatWorkspaceId,
    conversationId: Schema.optional(ConversationId),
  }),
  Schema.TaggedStruct("ChatHistoryStep", {
    workspaceId: ChatWorkspaceId,
    conversationId: Schema.optional(ConversationId),
  }),
  Schema.TaggedStruct("ChatReconcile", {
    workspaceId: ChatWorkspaceId,
    conversationId: ConversationId,
    queuedAt: Schema.optional(Schema.Number),
  }),
  Schema.TaggedStruct("ChatFetchReplies", {
    workspaceId: ChatWorkspaceId,
    conversationId: ExternalId,
    rootId: ExternalId,
    queuedAt: Schema.optional(Schema.Number),
  }),
  Schema.TaggedStruct("ChatSnapshotList", {
    workspaceId: ChatWorkspaceId,
    fileId: ExternalId,
  }),
  Schema.TaggedStruct("ChatRefreshReads", {
    accountId: ChatAccountId,
    conversationIds: Schema.Array(ConversationId),
  }),
  Schema.TaggedStruct("ChatSyncMemberships", {
    workspaceId: ChatWorkspaceId,
    accountId: ChatAccountId,
  }),
  Schema.TaggedStruct("ChatPollPresence", { workspaceId: ChatWorkspaceId }),
  Schema.TaggedStruct("ChatSyncRosters", {
    workspaceId: ChatWorkspaceId,
    offset: Schema.optional(Schema.NonNegativeInt),
    after: Schema.optional(ExternalId),
  }),
  Schema.TaggedStruct("ChatResolveMembers", {
    workspaceId: ChatWorkspaceId,
    memberIds: Schema.Array(ExternalId),
  }),
  Schema.TaggedStruct("ChatDelete", {
    target: Schema.Union(
      Schema.TaggedStruct("Workspace", { workspaceId: ChatWorkspaceId }),
      Schema.TaggedStruct("Account", { accountId: ChatAccountId })
    ),
  }),
  Schema.TaggedStruct("ChatBotInspect", { authAccountId: Schema.String }),
  Schema.TaggedStruct("ChatSweep", {})
);
export type ChatJob = typeof ChatJob.Type;

const CHAT_SCHEDULE_GROUP = "chat:schedules";

export const chatGroupOf = (job: ChatJob) => {
  switch (job._tag) {
    case "ChatRefreshReads":
      return `chat:${job.accountId}`;
    case "ChatDelete":
      return job.target._tag === "Workspace"
        ? `chat:${job.target.workspaceId}`
        : `chat:${job.target.accountId}`;
    case "ChatSweep":
      return CHAT_SCHEDULE_GROUP;
    case "ChatBotInspect":
      return `chat:bot:${job.authAccountId}`;
    case "ChatBackfill":
      return `chat:${job.workspaceId}:search`;
    case "ChatFetchReplies":
      return `chat:${job.workspaceId}:replies`;
    case "ChatFollowUps":
      return `chat:${job.workspaceId}:follow-ups`;
    case "ChatSnapshotList":
      return `chat:${job.workspaceId}:lists`;
    case "ChatHistoryStep":
    case "ChatReconcile":
      return `chat:${job.workspaceId}:history`;
    case "ChatPollPresence":
      return `chat:${job.workspaceId}:presence`;
    case "ChatWorkspaceSync":
    case "ChatSyncMemberships":
      return `chat:${job.workspaceId}:sync`;
    case "ChatResolveMembers":
      return `chat:${job.workspaceId}:resolve`;
    case "ChatSyncRosters":
      return `chat:${job.workspaceId}:members`;
    default:
      return `chat:${job.workspaceId}`;
  }
};

export const encodeChatJob = Schema.encodeSync(Schema.parseJson(ChatJob));
export const decodeChatJob = Schema.decodeUnknown(Schema.parseJson(ChatJob));
