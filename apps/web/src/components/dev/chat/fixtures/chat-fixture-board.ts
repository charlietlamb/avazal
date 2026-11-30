import type {
  BoardConversation,
  BoardMessage,
  ChatBoard,
} from "@avazal/fixtures/chat-board-builders";
import type { SidebarRow, ThreadPage } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type {
  ChatCapabilities,
  Conversation,
  Member,
  MemberFields,
} from "@avazal/schema/chat/chat";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  type ExternalId,
} from "@avazal/schema/chat/ids";
import {
  type ChatMessage,
  replierOf,
} from "@avazal/schema/chat/messages/message";
import {
  mentionTargets,
  previewText,
} from "@avazal/schema/chat/messages/rich-text";
import {
  ChatOperation,
  ChatOperations,
} from "@avazal/schema/chat/operations/operations";
import { Schema } from "effect";
import { FIXTURE_TABS } from "@/components/dev/chat/chat-surface-tabs";

export const FIXTURE_WORKSPACE_ID = ChatWorkspaceId.make("chws_board");

const SLACK_LIKE: ChatCapabilities = {
  presence: "poll-one",
  typing: "avazal-only",
  readState: "write+poll",
  threadReadState: "avazal-only",
  threads: "all-conversations",
  customEmoji: true,
  scheduleSend: true,
  pins: true,
  bookmarks: true,
  canvases: true,
  lists: true,
  huddles: true,
  linkOut: { label: "Slack" },
};

export const atHour = (now: Date, day: number, hour: number, minute = 0) => {
  const at = new Date(now);
  at.setDate(at.getDate() + day);
  at.setHours(hour, minute, 0, 0);
  return at;
};

export const conversationIdOf = (externalId: string) =>
  ConversationId.make(`chcv_${externalId.toLowerCase()}`);

export const boardEntry = (board: ChatBoard, id: string) =>
  board.conversations.find(
    (entry) =>
      entry.fields.externalId === id ||
      conversationIdOf(entry.fields.externalId) === id
  );

const ADMIN_ONLY: Partial<Record<ChatOperation, string>> = {
  postingPermissions: "Only admins can change this",
  deleteChannel: "Only admins can delete channels",
};

const FIXTURE_OPERATIONS = Schema.decodeUnknownSync(ChatOperations)(
  Object.fromEntries(
    ChatOperation.literals.map((operation) => {
      const reason = ADMIN_ONLY[operation];
      return [
        operation,
        reason === undefined
          ? { _tag: "SessionRequired" }
          : { _tag: "Forbidden", reason },
      ];
    })
  )
);

export const fixtureConnection = (
  board: ChatBoard,
  status: WorkspaceConnection["workspace"]["status"]
): WorkspaceConnection => ({
  workspace: {
    id: FIXTURE_WORKSPACE_ID,
    provider: "slack",
    externalId: board.workspace.externalId,
    name: board.workspace.name,
    domain: board.workspace.domain,
    iconUrl: board.workspace.iconUrl,
    plan: board.workspace.plan,
    status,
    statusReason: null,
    capabilities: SLACK_LIKE,
    ownAppId: board.workspace.ownAppId,
    historyDays: 90,
  },
  account: {
    id: ChatAccountId.make("chac_board"),
    workspaceId: FIXTURE_WORKSPACE_ID,
    memberId: board.me,
    status: status === "disconnected" ? "revoked" : "active",
    operations: FIXTURE_OPERATIONS,
  },
  sync:
    status === "connecting"
      ? { conversations: 13, backfilled: 5, complete: 2 }
      : null,
});

export const fixtureMembers = (board: ChatBoard): readonly Member[] =>
  board.members.map((member) => ({
    ...member,
    workspaceId: FIXTURE_WORKSPACE_ID,
  }));

export const fixtureConversation = (
  entry: BoardConversation
): Conversation => ({
  id: conversationIdOf(entry.fields.externalId),
  workspaceId: FIXTURE_WORKSPACE_ID,
  ...entry.fields,
  tabs: FIXTURE_TABS[entry.fields.externalId] ?? entry.fields.tabs,
  latestMessageAt: entry.messages.at(-1)?.sentAt ?? null,
});

const rootPreviewOf = (entry: BoardConversation, message: BoardMessage) => {
  const thread = message.thread;
  if (thread === null || !thread.broadcast || thread.rootId === message.id) {
    return null;
  }
  const root = entry.messages.find(
    (candidate) => candidate.id === thread.rootId
  );
  return root === undefined ? null : previewText(root.content);
};

const replyAppsOf = (entry: BoardConversation, message: BoardMessage) =>
  [
    ...new Map(
      entry.messages.flatMap((reply) => {
        const replier = replierOf(reply.author);
        return reply.thread?.rootId === message.id &&
          reply.id !== message.id &&
          reply.author._tag === "App" &&
          replier !== null
          ? [[replier, reply.author] as const]
          : [];
      })
    ).values(),
  ].map(({ _tag, ...app }) => app);

export const fixtureMessage = (
  entry: BoardConversation,
  message: BoardMessage
): ChatMessage => ({
  ...message,
  conversationId: conversationIdOf(entry.fields.externalId),
  thread:
    message.thread === null
      ? null
      : {
          ...message.thread,
          following: entry.following.includes(message.thread.rootId),
          rootPreview: rootPreviewOf(entry, message),
          replyApps: replyAppsOf(entry, message),
        },
  reactions: message.reactions.map((reaction) => ({
    emoji: reaction.emoji,
    count: reaction.memberIds.length,
    memberIds: reaction.memberIds,
  })),
  deletedAt: null,
});

export const isTopLevel = (message: BoardMessage) =>
  message.thread === null ||
  message.thread.rootId === message.id ||
  message.thread.broadcast;

const authorOf = (message: BoardMessage) =>
  message.author._tag === "Member" ? message.author.memberId : null;

const readAt = (entry: BoardConversation) =>
  entry.messages.find((message) => message.id === entry.lastReadId)?.sentAt ??
  null;

const unreadOf = (entry: BoardConversation, me: ExternalId) => {
  const read = readAt(entry);
  return entry.messages.filter(
    (message) =>
      isTopLevel(message) &&
      authorOf(message) !== me &&
      (read === null || message.sentAt > read)
  );
};

const externalOrgIdsOf = (
  entry: BoardConversation,
  members: readonly MemberFields[]
) =>
  entry.fields.shared === "external"
    ? [
        ...new Set(
          entry.memberIds.flatMap((id) => {
            const org = members.find(
              (member) => member.externalId === id
            )?.orgExternalId;
            return org == null ? [] : [org];
          })
        ),
      ]
    : undefined;

export const fixtureRow = (
  entry: BoardConversation,
  me: ExternalId,
  members: readonly MemberFields[]
): SidebarRow => {
  const unread = unreadOf(entry, me);
  const direct = entry.fields.kind === "dm" || entry.fields.kind === "group";
  return {
    conversation: fixtureConversation(entry),
    unread: unread.length,
    mentions: direct
      ? unread.length
      : unread.filter((message) =>
          mentionTargets(message.content).some(
            (target) =>
              target === me || target === "here" || target === "channel"
          )
        ).length,
    muted: entry.muted,
    closed: false,
    groupMemberIds: entry.fields.kind === "group" ? entry.memberIds : undefined,
    externalOrgIds: externalOrgIdsOf(entry, members),
  };
};

export const fixtureThread = (
  entry: BoardConversation,
  root: BoardMessage,
  members: readonly Member[]
): ThreadPage => ({
  root: fixtureMessage(entry, root),
  replies: entry.messages
    .filter(
      (message) => message.thread?.rootId === root.id && message.id !== root.id
    )
    .map((message) => fixtureMessage(entry, message)),
  members,
});
