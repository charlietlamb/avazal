import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { useQuery } from "@tanstack/react-query";
import { createContext, use } from "react";
import { repliesQuery } from "@/chat/data/chat-queries";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useLinkedMessage } from "@/components/tasks/messages/use-linked-message";

export const MessagePreviewSourceContext = createContext<ChatMessage | null>(
  null
);

const changedAt = (message: ChatMessage) =>
  Math.max(
    message.sentAt.getTime(),
    message.editedAt?.getTime() ?? 0,
    message.deletedAt?.getTime() ?? 0
  );

export function useMessagePreviewSource(refValue: TaskRef, enabled = false) {
  const source = use(MessagePreviewSourceContext);
  const { workspaceId } = useChatDirectory();
  const { conversation, messageId } = useLinkedMessage(refValue);
  const known =
    source?.id === messageId && source.conversationId === conversation?.id
      ? source
      : null;
  const query = useQuery({
    ...repliesQuery(workspaceId, conversation?.id ?? null, messageId),
    enabled: (state) =>
      enabled && (known === null || state.state.isInvalidated),
    retry: false,
    placeholderData:
      known === null ? undefined : { root: known, replies: [], members: [] },
    select: (thread) =>
      known !== null && changedAt(known) > changedAt(thread.root)
        ? known
        : thread.root,
  });
  return { conversation, messageId, query };
}
