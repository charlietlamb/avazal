import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  ChatEmoji,
  ChatOrg,
  Conversation,
  Member,
  MemberStatus,
  Presence,
  ReadCursor,
  Usergroup,
  Workspace,
} from "./chat";
import {
  ConnectCommand,
  ConnectInvites,
  ConnectRecovery,
  ConnectResult,
} from "./chat-connect";
import { FeaturedWorkflowList } from "./chat-featured-workflows";
import { ChatWorkspaceId, ConversationId, ExternalId } from "./chat-ids";
import { ChatMessage } from "./chat-message";
import {
  OperationHeaders,
  OperationId,
  OperationReceipt,
} from "./chat-operation-result";
import { ProfilePhotoRequest } from "./chat-profile-photo";
import { DEFAULT_SECTIONS, SidebarSection } from "./chat-sidebar-sections";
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

export const WorkspaceQuery = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const WorkspacePath = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const ChatLink = Schema.Struct({
  url: Schema.String,
  appUrl: Schema.optional(Schema.String),
});
export type ChatLink = typeof ChatLink.Type;

export const ConversationPath = Schema.Struct({
  conversationId: ConversationId,
});

export const ConversationLinkQuery = Schema.Struct({
  message: Schema.optional(ExternalId),
  thread: Schema.optional(ExternalId),
});
export type ConversationLinkQuery = typeof ConversationLinkQuery.Type;

export const MessagePath = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
});

export const ReactionPath = Schema.Struct({
  ...MessagePath.fields,
  emoji: Schema.String,
});

export const Seq = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.nonNegative()
);

const MESSAGE_PAGE_MAX = 200;

const MessageLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, MESSAGE_PAGE_MAX)
);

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
