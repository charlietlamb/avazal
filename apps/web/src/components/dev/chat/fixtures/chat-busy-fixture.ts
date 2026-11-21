import type {
  BoardConversation,
  ChatBoard,
} from "@avazal/fixtures/chat-board-builders";
import { ExternalId } from "@avazal/schema/chat/ids";
import { fixtureRow } from "@/components/dev/chat/fixtures/chat-fixture-board";
import type { ThreadSeed } from "@/components/dev/chat/fixtures/chat-threads-fixture";

/* The "busy" scene: hundreds of unread conversations and followed threads, to
   check counts, scrolling and J / K at scale. */
const BUSY_SIZE = 300;
const REPLIERS = ["U0MAYA", "U0TOM", "U0DANIEL", "U0PRIYA", "U0SARAH"];

export const busyConversations = (
  board: ChatBoard
): readonly BoardConversation[] => {
  const templates = board.conversations.filter(
    (entry) =>
      entry.fields.kind === "channel" &&
      fixtureRow(entry, board.me, board.members).unread > 0
  );
  return templates.length === 0
    ? []
    : Array.from({ length: BUSY_SIZE }, (_, index) => {
        const entry = templates[index % templates.length] as BoardConversation;
        return {
          ...entry,
          fields: {
            ...entry.fields,
            externalId: ExternalId.make(`C0BUSY${index}`),
            name: `${entry.fields.name ?? "chat"}-${index}`,
          },
        };
      });
};

export const busyThreadSeeds = (
  conversations: readonly BoardConversation[]
): readonly ThreadSeed[] =>
  conversations.map((entry, index) => ({
    ago: 4 + index * 97,
    channel: entry.fields.externalId,
    newReplies: (index % 4) + 1,
    replier: ExternalId.make(REPLIERS[index % REPLIERS.length] ?? "U0MAYA"),
    replies: (index % 7) + 2,
    text: `Follow-up ${index + 1}: can someone confirm the numbers before Friday?`,
  }));
