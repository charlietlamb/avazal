import type { ConversationId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { neighbourOf } from "@/chat/chat-tabs";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";

export function useCloseChatTab({
  activeId,
  onClose,
  tabs,
}: {
  readonly activeId: ConversationId | null;
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
}) {
  const navigate = useNavigate();
  return (id: ConversationId) => {
    onClose(id);
    if (id !== activeId) {
      return;
    }
    const next = neighbourOf(tabs, id);
    const target: ChatView =
      next === null
        ? { kind: "activity", tab: "all" }
        : { kind: "conversation", conversationId: next, threadId: null };
    navigate({ to: ".", search: patchChatSearch(target) }).catch(
      () => undefined
    );
  };
}
