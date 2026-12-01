import type { Conversation } from "@avazal/schema/chat/chat";
import { useNavigate } from "@tanstack/react-router";
import { panelKey } from "@/chat/channels/conversation-tabs";
import { panelSearch } from "@/chat/search/chat-search-patches";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { useConversationTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import { inOverlay, useCommandKeys } from "@/keyboard/use-command-keys";
import { stepIndex } from "@/lib/input/tab-keys";

export function useConversationTabKeys(
  conversation: Conversation,
  panel: ConversationPanel
) {
  const tabs = useConversationTabs(conversation);
  const navigate = useNavigate();
  const step = (by: 1 | -1) => {
    if (tabs.length < 2) {
      return false;
    }
    const current = tabs.findIndex((tab) => tab.key === panelKey(panel));
    const next = tabs[stepIndex(Math.max(current, 0), by, tabs.length)];
    if (next === undefined) {
      return false;
    }
    navigate({ to: ".", search: panelSearch(next.panel) }).catch(
      () => undefined
    );
    return true;
  };
  useCommandKeys(
    { "chat.tabNext": () => step(1), "chat.tabPrev": () => step(-1) },
    { capture: true, ignore: inOverlay, stop: true }
  );
}
