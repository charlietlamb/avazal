import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useQueryClient } from "@tanstack/react-query";
import { useStartFromMessage } from "@/agents/use-start-from-message";
import type { OutboxEntry } from "@/chat/composer/outbox/outbox";
import { landEntry } from "@/chat/composer/outbox/outbox-landing";

export function useLandEntry() {
  const queryClient = useQueryClient();
  const startRun = useStartFromMessage();
  return (entry: OutboxEntry, message: ChatMessage) => {
    landEntry(queryClient, entry, message);
    if (entry.run !== undefined) {
      startRun(entry.run, message, entry.createdAt);
    }
  };
}
