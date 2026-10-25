import type { ConversationId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { type ChatCommandId, chatCommandView } from "@/chat/chat-commands";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";
import { useCloseChatTab } from "@/chat/use-close-chat-tab";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";

export interface ChatCommandRunner {
  readonly run: (id: ChatCommandId) => boolean;
  readonly show: (view: ChatView) => void;
}

export function useRunChatCommand({
  activeId,
  onClose,
  tabs,
}: {
  readonly activeId: ConversationId | null;
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
}): ChatCommandRunner {
  const navigate = useNavigate();
  const closeTab = useCloseChatTab({ activeId, onClose, tabs });

  const show = (view: ChatView) => {
    navigate({ to: ".", search: patchChatSearch(view) }).catch(() => undefined);
  };

  const run = (id: ChatCommandId): boolean => {
    const view = chatCommandView(id);
    if (view !== null) {
      show(view);
      return true;
    }
    switch (id) {
      case "chat.closeTab":
        if (activeId === null) {
          return false;
        }
        closeTab(activeId);
        return true;
      case "chat.newMessage":
        openNewMessage();
        return true;
      case "settings.open":
        navigate({ to: "/settings" }).catch(() => undefined);
        return true;
      default:
        return false;
    }
  };

  return { run, show };
}
