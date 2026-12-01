import { Schema } from "effect";
import { ResolvedRefs } from "../../refs/refs-api";
import {
  ChatOrg,
  Conversation,
  Member,
  Presence,
  ReadCursor,
  Workspace,
} from "../chat";
import {
  ConversationId,
  ExternalId,
  SlackMemberId,
  SlackOrgId,
  SlackThreadRootId,
} from "../ids";
import { ChatMessage } from "../messages/message";
import { DEFAULT_SECTIONS, SidebarSection } from "../sidebar/sections";
import { SlackSidebarPrefs } from "../sidebar/slack-sidebar";
import { WorkspaceQuery } from "./chat";

export const SidebarRow = Schema.Struct({
  conversation: Conversation,
  unread: Schema.NonNegativeInt,
  mentions: Schema.NonNegativeInt,
  muted: Schema.Boolean,
  closed: Schema.Boolean,
  groupMemberIds: Schema.optional(Schema.Array(SlackMemberId)),
  externalOrgIds: Schema.optional(Schema.Array(SlackOrgId)),
  activeAt: Schema.optional(Schema.NullOr(Schema.Date)),
});
export type SidebarRow = typeof SidebarRow.Type;

export const SidebarScope = Schema.Literal("imported", "all");
export type SidebarScope = typeof SidebarScope.Type;

export const SidebarThreads = Schema.Struct({
  mentions: Schema.NonNegativeInt,
  unread: Schema.NonNegativeInt,
  withReplies: Schema.optionalWith(Schema.NonNegativeInt, {
    default: () => 0,
  }),
  conversations: Schema.optionalWith(Schema.Array(ConversationId), {
    default: () => [],
  }),
});
export type SidebarThreads = typeof SidebarThreads.Type;

export const NO_SIDEBAR_THREADS: SidebarThreads = {
  mentions: 0,
  unread: 0,
  withReplies: 0,
  conversations: [],
};

export const SidebarPage = Schema.Struct({
  workspace: Workspace,
  rows: Schema.Array(SidebarRow),
  threads: Schema.optionalWith(SidebarThreads, {
    default: () => NO_SIDEBAR_THREADS,
  }),
  sections: Schema.optionalWith(Schema.Array(SidebarSection), {
    default: () => DEFAULT_SECTIONS,
  }),
  members: Schema.Array(Member),
  orgs: Schema.Array(ChatOrg),
  slackSidebar: Schema.optionalWith(Schema.NullOr(SlackSidebarPrefs), {
    default: () => null,
  }),
  slackNotifications: Schema.optionalWith(Schema.Boolean, {
    default: () => false,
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

export const PAGES_BATCH = 40;

export const PagesRequest = Schema.Struct({
  conversationIds: Schema.Array(ConversationId).pipe(
    Schema.maxItems(PAGES_BATCH)
  ),
});

export const PagesResponse = Schema.Struct({
  pages: Schema.Array(MessagePage),
});

export const ThreadPage = Schema.Struct({
  root: ChatMessage,
  replies: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  missingReplies: Schema.optional(Schema.Boolean),
  refs: Schema.optional(ResolvedRefs),
});
export type ThreadPage = typeof ThreadPage.Type;

export const THREADS_BATCH = 40;

export const ThreadRef = Schema.Struct({
  conversationId: ConversationId,
  rootId: SlackThreadRootId,
});
export type ThreadRef = typeof ThreadRef.Type;

export const ThreadPagesRequest = Schema.Struct({
  threads: Schema.Array(ThreadRef).pipe(Schema.maxItems(THREADS_BATCH)),
});

export const ThreadPagesResponse = Schema.Struct({
  threads: Schema.Array(ThreadPage),
});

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
  actorId: Schema.NullOr(SlackMemberId),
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

export const THREADS_PAGE = 30;

export const ThreadsQuery = Schema.Struct({
  ...WorkspaceQuery.fields,
  limit: Schema.optionalWith(
    Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 500)),
    { default: () => THREADS_PAGE }
  ),
});

export const ThreadsPage = Schema.Struct({
  threads: Schema.Array(FollowedThread),
  conversations: Schema.Array(Conversation),
  hasMore: Schema.optionalWith(Schema.Boolean, { default: () => false }),
});
export type ThreadsPage = typeof ThreadsPage.Type;

export const MemberProfile = Schema.Struct({
  member: Member,
  presence: Schema.NullOr(Presence),
});
export type MemberProfile = typeof MemberProfile.Type;

export const ChatLink = Schema.Struct({
  url: Schema.String,
  appUrl: Schema.optional(Schema.String),
});
export type ChatLink = typeof ChatLink.Type;

export const ConversationLinkQuery = Schema.Struct({
  message: Schema.optional(ExternalId),
  thread: Schema.optional(ExternalId),
});
export type ConversationLinkQuery = typeof ConversationLinkQuery.Type;
