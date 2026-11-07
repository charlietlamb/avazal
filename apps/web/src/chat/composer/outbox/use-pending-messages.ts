import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  type OutboxEntry,
  pendingMessage,
  streamEntries,
  threadEntries,
  unlanded,
} from "@/chat/composer/outbox/outbox";
import { useOutboxEntries } from "@/chat/composer/sending/chat-write";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export type PendingEntries = ReadonlyMap<string, OutboxEntry>;

export function usePendingMessages(
  conversationId: ConversationId,
  threadRootId: ExternalId | null,
  landed: readonly ChatMessage[]
) {
  const entries = useOutboxEntries();
  const { me } = useChatDirectory();
  const pending = unlanded(
    threadRootId === null
      ? streamEntries(entries, conversationId)
      : threadEntries(entries, conversationId, threadRootId),
    landed,
    me
  );
  return {
    entries: new Map(pending.map((entry) => [entry.id, entry] as const)),
    messages: pending.map((entry) => pendingMessage(entry, me)),
  };
}
