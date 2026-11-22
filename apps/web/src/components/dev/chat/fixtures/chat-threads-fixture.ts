import type {
  BoardConversation,
  ChatBoard,
} from "@avazal/fixtures/chat-board-builders";
import { clockOf, plain } from "@avazal/fixtures/chat-board-builders";
import {
  type FollowedThread,
  NO_SIDEBAR_THREADS,
  type SidebarThreads,
  type ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  fixtureConversation,
  fixtureMembers,
  fixtureMessage,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

export interface ThreadSeed {
  readonly ago: number;
  readonly channel: ExternalId;
  readonly newReplies: number;
  readonly replier: ExternalId;
  readonly replies: number;
  readonly text: string;
}

const SEEDS: readonly ThreadSeed[] = [
  {
    ago: 4,
    channel: ExternalId.make("C0DESIGN"),
    newReplies: 2,
    replier: ExternalId.make("U0MAYA"),
    replies: 4,
    text: "Makes sense. Going with credits and a dollar total in the footer.",
  },
  {
    ago: 63,
    channel: ExternalId.make("C0NORTHWIND"),
    newReplies: 1,
    replier: ExternalId.make("U0MAYA"),
    replies: 3,
    text: "Thanks. They confirmed it looks right.",
  },
  {
    ago: 95,
    channel: ExternalId.make("C0CUSTOMERS"),
    newReplies: 0,
    replier: ExternalId.make("U0TOM"),
    replies: 6,
    text: "Acme signed. Moving them to usage-based from December.",
  },
  {
    ago: 1077,
    channel: ExternalId.make("C0ENG"),
    newReplies: 1,
    replier: ExternalId.make("U0DANIEL"),
    replies: 5,
    text: "Thursday works. I'll update the release calendar.",
  },
  {
    ago: 1213,
    channel: ExternalId.make("C0LEADERSHIP"),
    newReplies: 0,
    replier: ExternalId.make("U0PRIYA"),
    replies: 2,
    text: "Shared the Q4 hiring plan in the canvas, comments welcome.",
  },
  {
    ago: 1348,
    channel: ExternalId.make("C0BILLING"),
    newReplies: 0,
    replier: ExternalId.make("U0SARAH"),
    replies: 1,
    text: "Approved the Harbor discount at 12%.",
  },
  {
    ago: 3 * DAY_MINUTES + 120,
    channel: ExternalId.make("C0DESIGN"),
    newReplies: 0,
    replier: ExternalId.make("U0DANIEL"),
    replies: 8,
    text: "Logo files are in the brand folder now.",
  },
  {
    ago: 3 * DAY_MINUTES + 190,
    channel: ExternalId.make("C0CUSTOMERS"),
    newReplies: 0,
    replier: ExternalId.make("U0MAYA"),
    replies: 3,
    text: "Lumen Health want a pilot scope by Friday.",
  },
];

const followed = (
  entry: BoardConversation,
  seed: ThreadSeed,
  index: number,
  now: Date,
  board: ChatBoard
): FollowedThread | null => {
  const template = entry.messages[0];
  if (template === undefined) {
    return null;
  }
  const base = fixtureMessage(entry, template);
  const at = clockOf(now).minutesAgo(seed.ago);
  const rootId = ExternalId.make(`9${index}00000000.000000`);
  const thread = {
    rootId,
    replyCount: seed.replies,
    replyMemberIds: [seed.replier],
    latestReplyAt: at,
    broadcast: false,
    locked: false,
    following: true,
    rootPreview: null,
    replyApps: [],
  };
  const message = (
    id: ExternalId,
    sentAt: Date,
    authorId: ExternalId,
    text: string
  ): ChatMessage => ({
    ...base,
    id,
    sentAt,
    author: { _tag: "Member", memberId: authorId },
    content: plain(text),
    attachments: [],
    files: [],
    reactions: [],
    thread,
    editedAt: null,
    pinned: false,
  });
  return {
    root: message(
      rootId,
      clockOf(at).minutesAgo(HOUR_MINUTES),
      board.me,
      "Thread root"
    ),
    replies: [
      message(
        ExternalId.make(`9${index}00000001.000000`),
        at,
        seed.replier,
        seed.text
      ),
    ],
    members: fixtureMembers(board),
    newReplies: seed.newReplies,
  };
};

export const designSidebarThreads = (
  page: ThreadsPage | null
): SidebarThreads => {
  const replied = (page?.threads ?? []).filter(
    (thread) => thread.newReplies > 0
  );
  return {
    ...NO_SIDEBAR_THREADS,
    withReplies: replied.length,
    conversations: [
      ...new Set(replied.map((thread) => thread.root.conversationId)),
    ],
  };
};

export const designThreadsPage = (
  board: ChatBoard,
  now: Date,
  seeds: readonly ThreadSeed[] = SEEDS
): ThreadsPage => {
  const entries = new Map(
    board.conversations.map((entry) => [entry.fields.externalId, entry])
  );
  const threads = seeds.flatMap((seed, index) => {
    const entry = entries.get(seed.channel);
    const thread =
      entry === undefined ? null : followed(entry, seed, index, now, board);
    return thread === null ? [] : [thread];
  });
  const channels = new Set(seeds.map((seed) => seed.channel));
  return {
    threads,
    hasMore: false,
    conversations: board.conversations
      .filter((entry) => channels.has(entry.fields.externalId))
      .map(fixtureConversation),
  };
};
