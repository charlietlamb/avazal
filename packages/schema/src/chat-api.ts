import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
  Multipart,
} from "@effect/platform";
import { Schema } from "effect";
import {
  ChatAccount,
  ChatEmoji,
  ChatOrg,
  Conversation,
  HistoryDays,
  Member,
  MemberStatus,
  Presence,
  ReadCursor,
  StoredChatEvent,
  Usergroup,
  Workspace,
} from "./chat";
import {
  ConnectCommand,
  ConnectInvites,
  ConnectRecovery,
  ConnectResult,
} from "./chat-connect";
import {
  FeaturedWorkflowCommand,
  FeaturedWorkflowList,
} from "./chat-featured-workflows";
import {
  FollowedThreadsImported,
  FollowedThreadsSnapshot,
} from "./chat-followed-threads";
import {
  ChatAccountId,
  ChatProviderId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "./chat-ids";
import {
  ImportSettings,
  SetChannelImport,
  SetImportMode,
} from "./chat-import-settings";
import { ChatMessage } from "./chat-message";
import {
  ImportPlan,
  MessageImportBatch,
  MessageImported,
} from "./chat-message-import";
import {
  OperationHeaders,
  OperationId,
  OperationReceipt,
} from "./chat-operation-result";
import { ProfilePhotoRequest } from "./chat-profile-photo";
import { RichText } from "./chat-rich-text";
import { SidebarEdit } from "./chat-sidebar-edits";
import {
  DEFAULT_SECTIONS,
  SidebarImported,
  SidebarSection,
  SlackSidebarSnapshot,
} from "./chat-sidebar-sections";
import { SlackSidebarPrefs } from "./chat-slack-sidebar";
import { UsergroupCommand, UsergroupWriteResult } from "./chat-usergroups";
import { Authentication } from "./principal";
import { ResolvedRefs } from "./refs/refs-api";

export const ChatWriteOutcome = Schema.Literal("unknown", "delivered");
export type ChatWriteOutcome = typeof ChatWriteOutcome.Type;

export class ChatRejected extends Schema.TaggedError<ChatRejected>()(
  "ChatRejected",
  {
    reason: Schema.String,
    outcome: Schema.optional(ChatWriteOutcome),
    reconciliationId: Schema.optional(OperationId),
    reconnect: Schema.optional(Schema.Boolean),
    recovery: Schema.optional(ConnectRecovery),
  },
  HttpApiSchema.annotations({ status: 422 })
) {}

export const SyncProgress = Schema.Struct({
  conversations: Schema.NonNegativeInt,
  backfilled: Schema.NonNegativeInt,
  complete: Schema.NonNegativeInt,
});

export const WorkspaceConnection = Schema.Struct({
  workspace: Workspace,
  account: ChatAccount,
  sync: Schema.NullOr(SyncProgress),
});
export type WorkspaceConnection = typeof WorkspaceConnection.Type;

export const ChatDisconnected = Schema.Struct({
  providerAccessRevoked: Schema.Boolean,
});
export type ChatDisconnected = typeof ChatDisconnected.Type;

export const ChatProviders = Schema.Struct({
  connectable: Schema.Array(ChatProviderId),
});
export type ChatProviders = typeof ChatProviders.Type;

export const SidebarRow = Schema.Struct({
  conversation: Conversation,
  unread: Schema.NonNegativeInt,
  mentions: Schema.NonNegativeInt,
  muted: Schema.Boolean,
  closed: Schema.Boolean,
  groupMemberIds: Schema.optional(Schema.Array(ExternalId)),
  activeAt: Schema.optional(Schema.NullOr(Schema.Date)),
});
export type SidebarRow = typeof SidebarRow.Type;

export const SidebarScope = Schema.Literal("imported", "all");
export type SidebarScope = typeof SidebarScope.Type;

export const SidebarPage = Schema.Struct({
  workspace: Workspace,
  rows: Schema.Array(SidebarRow),
  sections: Schema.optionalWith(Schema.Array(SidebarSection), {
    default: () => DEFAULT_SECTIONS,
  }),
  members: Schema.Array(Member),
  orgs: Schema.Array(ChatOrg),
  slackSidebar: Schema.optionalWith(Schema.NullOr(SlackSidebarPrefs), {
    default: () => null,
  }),
});
export type SidebarPage = typeof SidebarPage.Type;

export const ConversationDetail = Schema.Struct({
  conversation: Conversation,
  memberCount: Schema.NonNegativeInt,
  createdBy: Schema.NullOr(Member),
  createdAt: Schema.NullOr(Schema.Date),
});
export type ConversationDetail = typeof ConversationDetail.Type;

export const MessagePage = Schema.Struct({
  conversation: Conversation,
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  readCursor: Schema.NullOr(ReadCursor),
  hasOlder: Schema.Boolean,
  hasNewer: Schema.Boolean,
  backfilling: Schema.Boolean,
  historyCut: Schema.optional(Schema.Boolean),
  refs: Schema.optional(ResolvedRefs),
});
export type MessagePage = typeof MessagePage.Type;

export const ThreadPage = Schema.Struct({
  root: ChatMessage,
  replies: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  missingReplies: Schema.optional(Schema.Boolean),
  refs: Schema.optional(ResolvedRefs),
});
export type ThreadPage = typeof ThreadPage.Type;

export const ActivityTab = Schema.Literal(
  "all",
  "mentions",
  "threads",
  "reactions",
  "dms"
);
export type ActivityTab = typeof ActivityTab.Type;

export const ActivityKind = Schema.Literal(
  "mention",
  "reply",
  "reaction",
  "dm"
);
export type ActivityKind = typeof ActivityKind.Type;

export const ActivityItem = Schema.Struct({
  kind: ActivityKind,
  at: Schema.Date,
  message: ChatMessage,
  actorId: Schema.NullOr(ExternalId),
  emoji: Schema.NullOr(Schema.String),
});
export type ActivityItem = typeof ActivityItem.Type;

export const ActivityCounts = Schema.Struct({
  all: Schema.NonNegativeInt,
  dms: Schema.NonNegativeInt,
  mentions: Schema.NonNegativeInt,
  threads: Schema.NonNegativeInt,
});
export type ActivityCounts = typeof ActivityCounts.Type;

export const ActivityPage = Schema.Struct({
  counts: ActivityCounts,
  items: Schema.Array(ActivityItem),
  conversations: Schema.Array(Conversation),
  members: Schema.Array(Member),
});
export type ActivityPage = typeof ActivityPage.Type;

export const FollowedThread = Schema.Struct({
  ...ThreadPage.fields,
  newReplies: Schema.optionalWith(Schema.NonNegativeInt, { default: () => 0 }),
});
export type FollowedThread = typeof FollowedThread.Type;

export const ThreadsPage = Schema.Struct({
  threads: Schema.Array(FollowedThread),
  conversations: Schema.Array(Conversation),
});
export type ThreadsPage = typeof ThreadsPage.Type;

export const MemberProfile = Schema.Struct({
  member: Member,
  presence: Schema.NullOr(Presence),
});
export type MemberProfile = typeof MemberProfile.Type;

export const ChatEventPage = Schema.Struct({
  events: Schema.Array(StoredChatEvent),
});
export type ChatEventPage = typeof ChatEventPage.Type;

const WorkspaceQuery = Schema.Struct({ workspaceId: ChatWorkspaceId });
const WorkspacePath = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const ChatLink = Schema.Struct({
  url: Schema.String,
  appUrl: Schema.optional(Schema.String),
});
export type ChatLink = typeof ChatLink.Type;
const ConversationPath = Schema.Struct({ conversationId: ConversationId });
export const ConversationLinkQuery = Schema.Struct({
  message: Schema.optional(ExternalId),
  thread: Schema.optional(ExternalId),
});
export type ConversationLinkQuery = typeof ConversationLinkQuery.Type;
const MessagePath = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
});
const ReactionPath = Schema.Struct({
  ...MessagePath.fields,
  emoji: Schema.String,
});
const Seq = Schema.NumberFromString.pipe(Schema.int(), Schema.nonNegative());
const MESSAGE_PAGE_MAX = 200;
const MessageLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, MESSAGE_PAGE_MAX)
);

export class ChatWorkspacesApi extends HttpApiGroup.make("chatWorkspaces")
  .add(
    HttpApiEndpoint.get("list", "/v1/chat/workspaces").addSuccess(
      Schema.Array(WorkspaceConnection)
    )
  )
  .add(
    HttpApiEndpoint.get("providers", "/v1/chat/providers").addSuccess(
      ChatProviders
    )
  )
  .add(
    HttpApiEndpoint.post(
      "reimport",
      "/v1/chat/workspaces/:workspaceId/reimport"
    )
      .setPath(WorkspacePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put(
      "setHistory",
      "/v1/chat/workspaces/:workspaceId/history"
    )
      .setPath(WorkspacePath)
      .setPayload(Schema.Struct({ historyDays: HistoryDays }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "importSettings",
      "/v1/chat/workspaces/:workspaceId/import"
    )
      .setPath(WorkspacePath)
      .addSuccess(ImportSettings)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put(
      "setImportMode",
      "/v1/chat/workspaces/:workspaceId/import"
    )
      .setPath(WorkspacePath)
      .setPayload(SetImportMode)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put(
      "setChannelImport",
      "/v1/chat/workspaces/:workspaceId/import/:conversationId"
    )
      .setPath(
        Schema.Struct({
          workspaceId: ChatWorkspaceId,
          conversationId: ConversationId,
        })
      )
      .setPayload(SetChannelImport)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.del("disconnect", "/v1/chat/accounts/:accountId")
      .setPath(Schema.Struct({ accountId: ChatAccountId }))
      .addSuccess(ChatDisconnected)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export class ChatReadApi extends HttpApiGroup.make("chatRead")
  .add(
    HttpApiEndpoint.get(
      "featuredWorkflows",
      "/v1/chat/conversations/:conversationId/featured-workflows"
    )
      .setPath(ConversationPath)
      .addSuccess(FeaturedWorkflowList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get("sidebar", "/v1/chat/sidebar")
      .setUrlParams(
        Schema.Struct({
          ...WorkspaceQuery.fields,
          scope: Schema.optional(SidebarScope),
        })
      )
      .addSuccess(SidebarPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "conversation",
      "/v1/chat/conversations/:conversationId"
    )
      .setPath(ConversationPath)
      .addSuccess(ConversationDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "messages",
      "/v1/chat/conversations/:conversationId/messages"
    )
      .setPath(ConversationPath)
      .setUrlParams(
        Schema.Struct({
          before: Schema.optional(ExternalId),
          after: Schema.optional(ExternalId),
          around: Schema.optional(ExternalId),
          limit: Schema.optional(MessageLimit),
        })
      )
      .addSuccess(MessagePage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "replies",
      "/v1/chat/conversations/:conversationId/messages/:messageId/replies"
    )
      .setPath(MessagePath)
      .addSuccess(ThreadPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("activity", "/v1/chat/activity")
      .setUrlParams(
        Schema.Struct({
          ...WorkspaceQuery.fields,
          tab: Schema.optionalWith(ActivityTab, { default: () => "all" }),
        })
      )
      .addSuccess(ActivityPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("threads", "/v1/chat/threads")
      .setUrlParams(WorkspaceQuery)
      .addSuccess(ThreadsPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("emoji", "/v1/chat/workspaces/:workspaceId/emoji")
      .setPath(WorkspacePath)
      .addSuccess(Schema.Array(ChatEmoji))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "file",
      "/v1/chat/workspaces/:workspaceId/files/:fileId"
    )
      .setPath(Schema.Struct({ ...WorkspacePath.fields, fileId: ExternalId }))
      .setUrlParams(
        Schema.Struct({
          variant: Schema.optionalWith(Schema.Literal("thumb", "full"), {
            default: () => "full",
          }),
          download: Schema.optional(Schema.Literal("1")),
        })
      )
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "conversationLink",
      "/v1/chat/conversations/:conversationId/link"
    )
      .setPath(ConversationPath)
      .setUrlParams(ConversationLinkQuery)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "workspaceLink",
      "/v1/chat/workspaces/:workspaceId/link"
    )
      .setPath(WorkspacePath)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export const SendMessageRequest = Schema.Struct({
  content: RichText,
  threadRootId: Schema.optional(ExternalId),
  broadcast: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  fileIds: Schema.optionalWith(Schema.Array(ExternalId), {
    default: () => [],
  }),
});
export type SendMessageRequest = typeof SendMessageRequest.Type;

export const RecordSentRequest = Schema.Struct({
  message: Schema.Unknown,
});
export type RecordSentRequest = typeof RecordSentRequest.Type;

export const ScheduleMessageRequest = Schema.Struct({
  ...SendMessageRequest.fields,
  sendAt: Schema.Date,
});
export type ScheduleMessageRequest = typeof ScheduleMessageRequest.Type;

export const ScheduledMessage = Schema.Struct({
  id: ExternalId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
  threadUnknown: Schema.optional(Schema.Boolean),
  sendAt: Schema.Date,
  content: RichText,
});
export type ScheduledMessage = typeof ScheduledMessage.Type;

export const UploadedFile = Schema.Struct({
  fileId: ExternalId,
  name: Schema.String,
  mimeType: Schema.String,
  size: Schema.NonNegativeInt,
});
export type UploadedFile = typeof UploadedFile.Type;

export const FileUploadRequest = HttpApiSchema.MultipartStream(
  Schema.Struct({
    file: Multipart.SingleFileSchema,
    title: Schema.optional(Schema.String),
    snippetType: Schema.optional(Schema.String),
  })
);

export const MessageActionRequest = Schema.Struct({
  actionId: Schema.String,
  blockId: Schema.NullOr(Schema.String),
  value: Schema.NullOr(Schema.String),
});
export type MessageActionRequest = typeof MessageActionRequest.Type;

export const ForwardRequest = Schema.Struct({
  conversationId: ConversationId,
  note: Schema.NullOr(RichText),
});

export class ChatWriteApi extends HttpApiGroup.make("chatWrite")
  .add(
    HttpApiEndpoint.put(
      "mutateFeaturedWorkflows",
      "/v1/chat/conversations/:conversationId/featured-workflows"
    )
      .setHeaders(OperationHeaders)
      .setPath(ConversationPath)
      .setPayload(FeaturedWorkflowCommand)
      .addSuccess(FeaturedWorkflowList)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "send",
      "/v1/chat/conversations/:conversationId/messages"
    )
      .setPath(ConversationPath)
      .setPayload(SendMessageRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "recordSent",
      "/v1/chat/conversations/:conversationId/messages/sent"
    )
      .setPath(ConversationPath)
      .setPayload(RecordSentRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "edit",
      "/v1/chat/conversations/:conversationId/messages/:messageId"
    )
      .setPath(MessagePath)
      .setPayload(Schema.Struct({ content: RichText }))
      .addSuccess(ChatMessage)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "remove",
      "/v1/chat/conversations/:conversationId/messages/:messageId"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "react",
      "/v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji"
    )
      .setPath(ReactionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unreact",
      "/v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji"
    )
      .setPath(ReactionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "pin",
      "/v1/chat/conversations/:conversationId/messages/:messageId/pin"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unpin",
      "/v1/chat/conversations/:conversationId/messages/:messageId/pin"
    )
      .setPath(MessagePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "link",
      "/v1/chat/conversations/:conversationId/messages/:messageId/link"
    )
      .setPath(MessagePath)
      .addSuccess(ChatLink)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "forward",
      "/v1/chat/conversations/:conversationId/messages/:messageId/forward"
    )
      .setPath(MessagePath)
      .setPayload(ForwardRequest)
      .addSuccess(ChatMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "action",
      "/v1/chat/conversations/:conversationId/messages/:messageId/actions"
    )
      .setPath(MessagePath)
      .setPayload(MessageActionRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "schedule",
      "/v1/chat/conversations/:conversationId/scheduled"
    )
      .setHeaders(OperationHeaders)
      .setPath(ConversationPath)
      .setPayload(ScheduleMessageRequest)
      .addSuccess(ScheduledMessage, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "scheduled",
      "/v1/chat/workspaces/:workspaceId/scheduled"
    )
      .setPath(WorkspacePath)
      .addSuccess(Schema.Array(ScheduledMessage))
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.del(
      "unschedule",
      "/v1/chat/conversations/:conversationId/scheduled/:scheduledId"
    )
      .setHeaders(OperationHeaders)
      .setPath(
        Schema.Struct({ ...ConversationPath.fields, scheduledId: ExternalId })
      )
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importFollowedThreads",
      "/v1/chat/workspaces/:workspaceId/followed-threads"
    )
      .setPath(WorkspacePath)
      .setPayload(FollowedThreadsSnapshot)
      .addSuccess(FollowedThreadsImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-import"
    )
      .setPath(WorkspacePath)
      .setPayload(SlackSidebarSnapshot)
      .addSuccess(SidebarImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.patch(
      "editSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-sections"
    )
      .setPath(WorkspacePath)
      .setPayload(SidebarEdit)
      .addSuccess(Schema.Array(SidebarSection))
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "resetSidebarSections",
      "/v1/chat/workspaces/:workspaceId/sidebar-import/reset"
    )
      .setPath(WorkspacePath)
      .addSuccess(SidebarImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "importMessages",
      "/v1/chat/workspaces/:workspaceId/messages/import"
    )
      .setPath(WorkspacePath)
      .setPayload(MessageImportBatch)
      .addSuccess(MessageImported)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "messageImportPlan",
      "/v1/chat/workspaces/:workspaceId/messages/import"
    )
      .setPath(WorkspacePath)
      .addSuccess(ImportPlan)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("upload", "/v1/chat/workspaces/:workspaceId/files")
      .setPath(WorkspacePath)
      .setPayload(FileUploadRequest)
      .addSuccess(UploadedFile, { status: 201 })
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}

const MemberLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, 1000)
);

export const UsergroupPage = Schema.Struct({
  usergroups: Schema.Array(Usergroup),
  members: Schema.Array(Member),
});
export type UsergroupPage = typeof UsergroupPage.Type;

export const DndRequest = Schema.Struct({ until: Schema.NullOr(Schema.Date) });
export type DndRequest = typeof DndRequest.Type;

export const ManualPresence = Schema.Literal("auto", "away");
export type ManualPresence = typeof ManualPresence.Type;

export const PresenceRequest = Schema.Struct({ state: ManualPresence });
export type PresenceRequest = typeof PresenceRequest.Type;

export const ProfileRequest = Schema.Struct({
  name: Schema.optional(Schema.String.pipe(Schema.minLength(1))),
  displayName: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  pronouns: Schema.optional(Schema.String),
});
export type ProfileRequest = typeof ProfileRequest.Type;

export const ResolveMembersRequest = Schema.Struct({
  memberIds: Schema.Array(ExternalId).pipe(Schema.maxItems(100)),
});
export type ResolveMembersRequest = typeof ResolveMembersRequest.Type;

export const ResolveMembersResult = Schema.Struct({
  queued: Schema.NonNegativeInt,
});

export class ChatPeopleApi extends HttpApiGroup.make("chatPeople")
  .add(
    HttpApiEndpoint.get(
      "connectInvites",
      "/v1/chat/workspaces/:workspaceId/connect-invites"
    )
      .setPath(WorkspacePath)
      .setUrlParams(
        Schema.Struct({
          cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(512))),
        })
      )
      .addSuccess(ConnectInvites)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.post(
      "connectWrite",
      "/v1/chat/workspaces/:workspaceId/connect-invites"
    )
      .setPath(WorkspacePath)
      .setHeaders(OperationHeaders)
      .setPayload(ConnectCommand)
      .addSuccess(ConnectResult)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "operationReceipt",
      "/v1/chat/workspaces/:workspaceId/operations/:operationId"
    )
      .setPath(
        Schema.Struct({ ...WorkspacePath.fields, operationId: OperationId })
      )
      .addSuccess(OperationReceipt)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("setPhoto", "/v1/chat/workspaces/:workspaceId/me/photo")
      .setHeaders(OperationHeaders)
      .setPath(WorkspacePath)
      .setPayload(ProfilePhotoRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "member",
      "/v1/chat/workspaces/:workspaceId/members/:memberId"
    )
      .setPath(Schema.Struct({ ...WorkspacePath.fields, memberId: ExternalId }))
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("members", "/v1/chat/workspaces/:workspaceId/members")
      .setPath(WorkspacePath)
      .setUrlParams(
        Schema.Struct({
          query: Schema.optional(Schema.String),
          limit: Schema.optional(MemberLimit),
        })
      )
      .addSuccess(Schema.Array(Member))
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "resolveMembers",
      "/v1/chat/workspaces/:workspaceId/members/resolve"
    )
      .setPath(WorkspacePath)
      .setPayload(ResolveMembersRequest)
      .addSuccess(ResolveMembersResult)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get(
      "usergroups",
      "/v1/chat/workspaces/:workspaceId/usergroups"
    )
      .setPath(WorkspacePath)
      .addSuccess(UsergroupPage)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post(
      "writeUsergroup",
      "/v1/chat/workspaces/:workspaceId/usergroups"
    )
      .setHeaders(OperationHeaders)
      .setPath(WorkspacePath)
      .setPayload(UsergroupCommand)
      .addSuccess(UsergroupWriteResult)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setStatus",
      "/v1/chat/workspaces/:workspaceId/me/status"
    )
      .setPath(WorkspacePath)
      .setPayload(MemberStatus)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("setDnd", "/v1/chat/workspaces/:workspaceId/me/dnd")
      .setPath(WorkspacePath)
      .setPayload(DndRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setPresence",
      "/v1/chat/workspaces/:workspaceId/me/presence"
    )
      .setPath(WorkspacePath)
      .setPayload(PresenceRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put(
      "setProfile",
      "/v1/chat/workspaces/:workspaceId/me/profile"
    )
      .setPath(WorkspacePath)
      .setPayload(ProfileRequest)
      .addSuccess(MemberProfile)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}

export class ChatEventsApi extends HttpApiGroup.make("chatEvents")
  .add(HttpApiEndpoint.get("stream", "/v1/chat/events"))
  .add(
    HttpApiEndpoint.get("list", "/v1/chat/events/list")
      .setUrlParams(Schema.Struct({ ...WorkspaceQuery.fields, after: Seq }))
      .addSuccess(ChatEventPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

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
    HttpApiEndpoint.post("read", "/v1/realtime/read")
      .setPayload(ReadRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export class ChatWebhooksApi extends HttpApiGroup.make("chatWebhooks")
  .add(
    HttpApiEndpoint.post("slackEvents", "/webhooks/slack/events")
      .addSuccess(Schema.Unknown)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.post("slackInteractivity", "/webhooks/slack/interactivity")
      .addSuccess(HttpApiSchema.Empty(200))
      .addError(HttpApiError.Unauthorized)
  ) {}
