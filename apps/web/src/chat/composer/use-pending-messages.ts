import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { useOutboxEntries } from "@/chat/composer/chat-write";
import {
  type OutboxEntry,
  pendingMessage,
  streamEntries,
  threadEntries,
} from "@/chat/composer/outbox";
import { useChatDirectory } from "@/components/chat/chat-context";

export type PendingEntries = ReadonlyMap<string, OutboxEntry>;

export function usePendingMessages(
  conversationId: ConversationId,
  threadRootId: ExternalId | null
) {
  const entries = useOutboxEntries();
  const { me } = useChatDirectory();
  const pending =
    threadRootId === null
      ? streamEntries(entries, conversationId)
      : threadEntries(entries, conversationId, threadRootId);
  return {
    entries: new Map(pending.map((entry) => [entry.id, entry] as const)),
    messages: pending.map((entry) => pendingMessage(entry, me)),
  };
}
