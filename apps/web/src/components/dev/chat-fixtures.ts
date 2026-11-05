import type {
  BoardConversation,
  BoardMessage,
  ChatBoard,
} from "@avazal/chat-fixtures/chat-board-builders";
import { chatBoard } from "@avazal/chat-fixtures/chat-boards";
import type {
  ActivityItem,
  ActivityPage,
  ConversationDetail,
  MessagePage,
  WorkspaceConnection,
} from "@avazal/schema/chat-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { Attachment, ChatMessage } from "@avazal/schema/chat-message";
import { mentionTargets } from "@avazal/schema/chat-rich-text";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat-sidebar-sections";
import { type ChatData, slot } from "@/chat/chat-data";
import type { ChatView, ShownActivityTab } from "@/chat/chat-view";
import { BROKEN_IMAGE_HREF } from "@/components/dev/broken-image";
import {
  conversationIdOf,
  fixtureConnection,
  fixtureConversation,
  fixtureMembers,
  fixtureMessage,
  fixtureRow,
  fixtureThread,
  isTopLevel,
} from "@/components/dev/chat-fixture-board";
import { paperMessages } from "@/components/dev/chat-paper-messages";
import { IMPORTED_SECTIONS } from "@/components/dev/chat-sections-fixture";
import { designThreadsPage } from "@/components/dev/chat-threads-fixture";
import { messageTypesConversation } from "@/components/dev/chat-type-fixtures";
import { videoConversation } from "@/components/dev/chat-video-fixtures";
import { FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";

export const CHAT_FIXTURE_STATES = [
  "design",
  "sections",
  "paper",
  "channel-empty",
  "types",
  "paging",
  "backfilling",
  "importing",
  "cut",
  "image-error",
  "loading",
  "empty",
  "unavailable",
  "connecting",
  "syncing",
  "disconnected",
  "error",
] as const;
export type ChatFixtureState = (typeof CHAT_FIXTURE_STATES)[number];
export const BARE_STATES: ReadonlySet<ChatFixtureState> = new Set([
  "design",
  "paper",
  "channel-empty",
  "types",
  "image-error",
]);

export const CHAT_FIXTURE_NOW = FIXTURE_NOW;

const designBoard = chatBoard(CHAT_FIXTURE_NOW);

const board: ChatBoard = {
  ...designBoard,
  conversations: [
    ...designBoard.conversations,
    messageTypesConversation(CHAT_FIXTURE_NOW),
    videoConversation(CHAT_FIXTURE_NOW),
  ],
};

export const CHAT_FIXTURE_TABS: readonly ConversationId[] = [
  conversationIdOf("C0DESIGN"),
  conversationIdOf("D0MAYA"),
];

const entryOf = (conversationId: ConversationId) =>
  board.conversations.find(
    (entry) => conversationIdOf(entry.fields.externalId) === conversationId
  );

const FIXTURE_CREATED_AT = new Date("2025-03-12T10:00:00Z");

const detailOf = (
  conversationId: ConversationId
): ConversationDetail | null => {
  const entry = entryOf(conversationId);
  if (entry === undefined) {
    return null;
  }
  return {
    conversation: fixtureConversation(entry),
    memberCount: entry.memberIds.length,
    createdBy:
      fixtureMembers(board).find((member) => member.externalId === board.me) ??
      null,
    createdAt: FIXTURE_CREATED_AT,
  };
};

const membersFor = (state: ChatFixtureState) =>
  fixtureMembers(board).map((member) =>
    state === "paper" ? { ...member, displayName: member.name } : member
  );

const DEV_LOGOS = "/dev/logos/";

const brokenUrl = (url: string | null | undefined) =>
  url === null || url === undefined ? null : BROKEN_IMAGE_HREF;

const withBrokenImage = (attachment: Attachment): Attachment => {
  switch (attachment._tag) {
    case "Unfurl":
    case "Card":
      return {
        ...attachment,
        imageUrl: brokenUrl(attachment.imageUrl),
        thumbUrl: brokenUrl(attachment.thumbUrl),
      };
    case "ProviderBlocks":
      return {
        ...attachment,
        payload: JSON.parse(
          JSON.stringify(attachment.payload).replaceAll(
            DEV_LOGOS,
            `${DEV_LOGOS}missing-`
          )
        ),
      };
    default:
      return attachment;
  }
};

const withBrokenImages = (message: ChatMessage): ChatMessage => ({
  ...message,
  attachments: message.attachments.map(withBrokenImage),
});

const messagePage = (
  conversationId: ConversationId,
  state: ChatFixtureState
): MessagePage | null => {
  const entry = entryOf(conversationId);
  if (entry === undefined) {
    return null;
  }
  const messages =
    state === "paper" ? paperMessages(CHAT_FIXTURE_NOW) : entry.messages;
  const read =
    state === "paper"
      ? messages[3]
      : messages.find((message) => message.id === entry.lastReadId);
  return {
    conversation: fixtureConversation(entry),
    messages: (state === "channel-empty" ? [] : messages)
      .filter(isTopLevel)
      .map((message) => fixtureMessage(entry, message))
      .map((message) =>
        state === "image-error" ? withBrokenImages(message) : message
      ),
    members: membersFor(state),
    readCursor:
      read === undefined
        ? null
        : { conversationId, messageId: read.id, at: read.sentAt },
    hasOlder: state === "paging" || state === "backfilling",
    hasNewer: false,
    backfilling: state === "backfilling",
    historyCut: state === "cut",
  };
};

const itemKind = (
  entry: BoardConversation,
  message: BoardMessage,
  me: ExternalId,
  direct: boolean
): ActivityItem["kind"] | null => {
  if (mentionTargets(message.content).includes(me)) {
    return "mention";
  }
  const thread = message.thread;
  if (
    thread !== null &&
    thread.rootId !== message.id &&
    entry.following.includes(thread.rootId)
  ) {
    return "reply";
  }
  return direct ? "dm" : null;
};

const activityItems = (source: ChatBoard): readonly ActivityItem[] =>
  source.conversations
    .flatMap((entry) =>
      entry.messages.flatMap((message): readonly ActivityItem[] => {
        const fixture = fixtureMessage(entry, message);
        const mine =
          message.author._tag === "Member" &&
          message.author.memberId === source.me;
        const direct =
          entry.fields.kind === "dm" || entry.fields.kind === "group";
        if (mine) {
          return message.reactions.flatMap((reaction) =>
            reaction.memberIds
              .filter((memberId) => memberId !== source.me)
              .map((memberId) => ({
                kind: "reaction" as const,
                at: message.sentAt,
                message: fixture,
                actorId: memberId,
                emoji: reaction.emoji,
              }))
          );
        }
        const kind = itemKind(entry, message, source.me, direct);
        return kind === null
          ? []
          : [
              {
                kind,
                at: message.sentAt,
                message: fixture,
                actorId: null,
                emoji: null,
              },
            ];
      })
    )
    .toSorted((left, right) => right.at.getTime() - left.at.getTime());

const TAB_KINDS: Record<ShownActivityTab, readonly ActivityItem["kind"][]> = {
  all: ["mention", "reply", "reaction", "dm"],
  dms: ["dm"],
  mentions: ["mention"],
  threads: ["reply"],
};

const tabItems = (tab: ShownActivityTab) =>
  activityItems(designBoard).filter((item) =>
    TAB_KINDS[tab].includes(item.kind)
  );

const activityPage = (tab: ShownActivityTab): ActivityPage => {
  const items = tabItems(tab);
  const ids = new Set(items.map((item) => item.message.conversationId));
  return {
    counts: {
      all: tabItems("all").length,
      dms: tabItems("dms").length,
      mentions: tabItems("mentions").length,
      threads: tabItems("threads").length,
    },
    items,
    conversations: designBoard.conversations
      .map(fixtureConversation)
      .filter((conversation) => ids.has(conversation.id)),
    members: fixtureMembers(board),
  };
};

const STATUS: Record<ChatFixtureState, "live" | "connecting" | "disconnected"> =
  {
    design: "live",
    sections: "live",
    paper: "live",
    "channel-empty": "live",
    types: "live",
    paging: "live",
    backfilling: "live",
    importing: "live",
    cut: "live",
    "image-error": "live",
    loading: "live",
    empty: "live",
    unavailable: "live",
    connecting: "live",
    syncing: "connecting",
    disconnected: "disconnected",
    error: "live",
  };

const withHistory = (
  state: ChatFixtureState,
  connection: WorkspaceConnection
): WorkspaceConnection =>
  state === "importing"
    ? {
        ...connection,
        sync: { conversations: 13, backfilled: 13, complete: 4 },
      }
    : connection;

const UNSYNCED: ReadonlySet<string> = new Set([
  "C0CUSTOMERS",
  "C0ENG",
  "C0NORTHWIND",
]);

const threadOf = (conversationId: ConversationId, threadId: ExternalId) => {
  const entry = entryOf(conversationId);
  const root = entry?.messages.find((message) => message.id === threadId);
  return entry === undefined || root === undefined
    ? null
    : fixtureThread(entry, root, fixtureMembers(board));
};

const UNCONNECTED: ReadonlySet<ChatFixtureState> = new Set([
  "empty",
  "unavailable",
  "connecting",
  "error",
]);

const WORKSPACES_FAILURE = {
  error: new TypeError("Failed to fetch"),
  retry: () => undefined,
};

const sectionsFor = (state: ChatFixtureState) =>
  state === "sections" ? IMPORTED_SECTIONS : DEFAULT_SECTIONS;

export const chatFixtureData = (
  state: ChatFixtureState,
  view: ChatView
): ChatData => {
  const loading = state === "loading";
  const connection = UNCONNECTED.has(state)
    ? null
    : withHistory(state, fixtureConnection(board, STATUS[state]));
  const rows = (
    state === "types" || state === "image-error" ? board : designBoard
  ).conversations
    .map((entry) => fixtureRow(entry, board.me))
    .map((row) =>
      state === "syncing" && UNSYNCED.has(row.conversation.externalId)
        ? {
            ...row,
            conversation: { ...row.conversation, latestMessageAt: null },
          }
        : row
    );
  const conversationId =
    view.kind === "conversation" ? view.conversationId : null;
  const threadId = view.kind === "conversation" ? view.threadId : null;
  const thread =
    conversationId === null || threadId === null
      ? null
      : threadOf(conversationId, threadId);
  const tab = view.kind === "activity" ? view.tab : "all";
  return {
    connection: slot(connection),
    connectable: state === "unavailable" ? [] : ["slack"],
    sidebar: slot(
      connection === null
        ? null
        : {
            workspace: connection.workspace,
            rows,
            sections: sectionsFor(state),
            members: membersFor(state),
            orgs: board.orgs,
            slackSidebar: null,
          }
    ),
    messages: slot(
      loading || conversationId === null
        ? null
        : messagePage(conversationId, state),
      loading
    ),
    older: {
      load: () => undefined,
      loading: state === "paging",
      warm: () => undefined,
    },
    linking: state === "connecting",
    detail:
      loading || conversationId === null ? null : detailOf(conversationId),
    thread: slot(loading ? null : thread, loading),
    threadImporting: false,
    activity: slot(loading ? null : activityPage(tab), loading),
    activityCounts: loading ? null : activityPage(tab).counts,
    threads: slot(
      loading ? null : designThreadsPage(designBoard, CHAT_FIXTURE_NOW),
      loading
    ),
    emoji: board.emoji,
    workspaces: connection === null ? [] : [connection],
    workspacesFailure: state === "error" ? WORKSPACES_FAILURE : null,
  };
};
