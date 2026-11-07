import type { ConversationId } from "@avazal/schema/chat/ids";
import { useNavigate } from "@tanstack/react-router";
import { type ChatCommandId, chatCommandView } from "@/chat/chat-commands";
import { patchChatSearch } from "@/chat/chat-search-patches";
import type { ChatView } from "@/chat/chat-view";
import { openNewMessage } from "@/chat/new-message-dialog";
import { CHAT_HOME_TAB } from "@/tabs/tab-schema";

export interface ChatCommandRunner {
  readonly run: (id: ChatCommandId) => boolean;
  readonly show: (view: ChatView) => void;
}

export function useRunChatCommand({
  activeId,
  closeTab,
}: {
  readonly activeId: ConversationId | null;
  readonly closeTab: (id: string) => void;
}): ChatCommandRunner {
  const navigate = useNavigate();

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
        closeTab(activeId ?? CHAT_HOME_TAB.id);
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
