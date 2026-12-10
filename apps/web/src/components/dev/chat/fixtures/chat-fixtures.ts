import type { ChatBoard } from "@avazal/fixtures/chat-board-builders";
import type {
  ConversationDetail,
  MessagePage,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { DEFAULT_SECTIONS } from "@avazal/schema/chat/sidebar/sections";
import { viewTarget } from "@/chat/activity/activity-open";
import { type ChatData, slot } from "@/chat/data/chat-data";
import { isDirect } from "@/chat/directory/chat-directory";
import type { ChatView } from "@/chat/view/chat-view";
import { BROKEN_IMAGE_HREF } from "@/components/dev/broken-image";
import { audioConversation } from "@/components/dev/chat/fixtures/chat-audio-fixtures";
import {
  busyConversations,
  busyThreadSeeds,
} from "@/components/dev/chat/fixtures/chat-busy-fixture";
import {
  boardEntry,
  conversationIdOf,
  fixtureConnection,
  fixtureConversation,
  fixtureMessage,
  fixtureRow,
  fixtureThread,
  isTopLevel,
} from "@/components/dev/chat/fixtures/chat-fixture-board";
import {
  FIXTURE_BOARD as designBoard,
  FIXTURE_MEMBERS,
} from "@/components/dev/chat/fixtures/chat-fixture-store";
import { paperMessages } from "@/components/dev/chat/fixtures/chat-paper-messages";
import { IMPORTED_SECTIONS } from "@/components/dev/chat/fixtures/chat-sections-fixture";
import {
  designSidebarThreads,
  designThreadsPage,
} from "@/components/dev/chat/fixtures/chat-threads-fixture";
import {
  investigationMessage,
  messageTypesConversation,
} from "@/components/dev/chat/fixtures/chat-type-fixtures";
import { videoConversation } from "@/components/dev/chat/fixtures/chat-video-fixtures";
import {
  devLogo,
  type LogoUrl,
  missingLogo,
} from "@/components/dev/chat/scenes/chat-type-blocks";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";

export const CHAT_FIXTURE_STATES = [
  "design",
  "busy",
  "large",
  "sections",
  "paper",
  "channel-empty",
  "types",
  "unread",
  "muted",
  "muted-badges",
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
  "busy",
  "paper",
  "channel-empty",
  "types",
  "unread",
  "muted",
  "muted-badges",
  "image-error",
]);

export const CHAT_FIXTURE_NOW = FIXTURE_NOW;

const BUSY = busyConversations(designBoard);

const UNREAD_TAIL = 12;

const withTypes = (logo: LogoUrl): ChatBoard => ({
  ...designBoard,
  conversations: [
    ...designBoard.conversations.map((entry) =>
      entry.fields.externalId === "C0DESIGN"
        ? {
            ...entry,
            messages: [...entry.messages, investigationMessage].toSorted(
              (left, right) => left.sentAt.getTime() - right.sentAt.getTime()
            ),
          }
        : entry
    ),
    ...BUSY,
    messageTypesConversation(CHAT_FIXTURE_NOW, logo),
    videoConversation(CHAT_FIXTURE_NOW),
    audioConversation(CHAT_FIXTURE_NOW),
  ],
});

const board = withTypes(devLogo);
const brokenBoard = withTypes(missingLogo);

export const CHAT_FIXTURE_TABS: readonly ConversationId[] = [
  conversationIdOf("C0DESIGN"),
  conversationIdOf("D0MAYA"),
];

const FIXTURE_CREATED_AT = new Date("2025-03-12T10:00:00Z");

const detailOf = (
  conversationId: ConversationId
): ConversationDetail | null => {
  const entry = boardEntry(board, conversationId);
  if (entry === undefined) {
    return null;
  }
  return {
    conversation: fixtureConversation(entry),
    memberCount: entry.memberIds.length,
    createdBy:
      FIXTURE_MEMBERS.find((member) => member.externalId === board.me) ?? null,
    createdAt: FIXTURE_CREATED_AT,
  };
};

const membersFor = (state: ChatFixtureState) =>
  FIXTURE_MEMBERS.map((member) =>
    state === "paper" ? { ...member, displayName: member.name } : member
  );

const boardMessages = (
  entry: ChatBoard["conversations"][number],
  state: ChatFixtureState
) => (state === "paper" ? paperMessages(CHAT_FIXTURE_NOW) : entry.messages);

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
    default:
      return attachment;
  }
};

const withBrokenImages = (message: ChatMessage): ChatMessage => ({
  ...message,
  attachments: message.attachments.map(withBrokenImage),
});

const readIn = (
  entry: ChatBoard["conversations"][number],
  messages: ChatBoard["conversations"][number]["messages"],
  state: ChatFixtureState
) => {
  switch (state) {
    case "paper":
      return messages[0];
    case "unread": {
      const sorted = messages
        .filter(isTopLevel)
        .toSorted(
          (left, right) => left.sentAt.getTime() - right.sentAt.getTime()
        );
      return sorted[Math.max(0, sorted.length - UNREAD_TAIL - 1)];
    }
    default:
      return messages.find((message) => message.id === entry.lastReadId);
  }
};

const messagePage = (
  conversationId: ConversationId,
  state: ChatFixtureState
): MessagePage | null => {
  const entry = boardEntry(
    state === "image-error" ? brokenBoard : board,
    conversationId
  );
  if (entry === undefined) {
    return null;
  }
  const messages = boardMessages(entry, state);
  const read = readIn(entry, messages, state);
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

const STATUS: Record<ChatFixtureState, "live" | "connecting" | "disconnected"> =
  {
    design: "live",
    busy: "live",
    large: "live",
    sections: "live",
    paper: "live",
    "channel-empty": "live",
    types: "live",
    unread: "live",
    muted: "live",
    "muted-badges": "live",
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
): WorkspaceConnection => {
  if (state === "importing") {
    return {
      ...connection,
      sync: { conversations: 13, backfilled: 13, complete: 4 },
    };
  }
  return state === "cut"
    ? { ...connection, workspace: { ...connection.workspace, plan: "free" } }
    : connection;
};

const UNSYNCED: ReadonlySet<string> = new Set([
  "C0CUSTOMERS",
  "C0ENG",
  "C0NORTHWIND",
]);

const threadOf = (
  conversationId: ConversationId,
  threadId: ExternalId,
  state: ChatFixtureState
) => {
  const entry = boardEntry(board, conversationId);
  if (entry === undefined) {
    return null;
  }
  const messages = boardMessages(entry, state);
  const root = messages.find((message) => message.id === threadId);
  return root === undefined
    ? null
    : fixtureThread({ ...entry, messages }, root, membersFor(state));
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

const MUTED_EVERY = 40;

const quietRow = (row: SidebarRow): SidebarRow =>
  isDirect(row.conversation)
    ? { ...row, mentions: 0, unread: 0 }
    : { ...row, mentions: 0, muted: true };

const MUTED_BADGES = new Map([
  ["C0GENERAL", { unread: 4, mentions: 0 }],
  ["C0DESIGN", { unread: 9, mentions: 1 }],
  ["D0MAYA", { unread: 3, mentions: 3 }],
  ["G0MAYADANIELPRIYA", { unread: 2, mentions: 2, closed: true }],
]);

const mutedBadgeRows = (rows: readonly SidebarRow[]) =>
  rows.flatMap((row) => {
    const counts = MUTED_BADGES.get(row.conversation.externalId);
    return counts === undefined ? [] : [{ ...row, ...counts, muted: true }];
  });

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
  const fixtureRows = (
    state === "types" || state === "unread" || state === "image-error"
      ? board
      : designBoard
  ).conversations
    .concat(state === "busy" ? BUSY : [])
    .map((entry) => fixtureRow(entry, board.me, board.members))
    .map((row) =>
      state === "syncing" && UNSYNCED.has(row.conversation.externalId)
        ? {
            ...row,
            conversation: { ...row.conversation, latestMessageAt: null },
          }
        : row
    )
    .map((row, index) =>
      state === "unread" && index % MUTED_EVERY === MUTED_EVERY - 1
        ? { ...row, muted: true }
        : row
    )
    .map((row) => (state === "muted" ? quietRow(row) : row));
  const rows =
    state === "muted-badges" ? mutedBadgeRows(fixtureRows) : fixtureRows;
  const followed =
    state === "busy"
      ? designThreadsPage(board, CHAT_FIXTURE_NOW, busyThreadSeeds(BUSY))
      : designThreadsPage(designBoard, CHAT_FIXTURE_NOW);
  const quiet = state === "muted" ? { ...followed, threads: [] } : followed;
  const threads = loading ? null : quiet;
  const sidebarThreads = designSidebarThreads(threads);
  const { conversationId, threadId } = viewTarget(
    view,
    { rows, members: membersFor(state) },
    threads
  );
  const thread =
    conversationId === null || threadId === null
      ? null
      : threadOf(conversationId, threadId, state);
  return {
    connection: slot(connection),
    connectable: state === "unavailable" ? [] : ["slack"],
    sidebar: slot(
      connection === null || loading
        ? null
        : {
            workspace: connection.workspace,
            rows,
            threads: sidebarThreads,
            sections: sectionsFor(state),
            members: membersFor(state),
            orgs: board.orgs,
            slackSidebar: null,
            slackNotifications: false,
          },
      loading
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
    threads: slot(threads, loading),
    emoji: board.emoji,
    workspaces: connection === null ? [] : [connection],
    workspacesFailure: state === "error" ? WORKSPACES_FAILURE : null,
  };
};
