import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate } from "@tanstack/react-router";
import { neighbourOf } from "@/chat/chat-tabs";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";
import { ChatHomeTab } from "@/components/chat/chat-home-tab";
import { ConversationTab } from "@/components/chat/conversation-tab";
import { NewMessageTabButton } from "@/components/chat/new-message/new-message-tab-button";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";

export function ChatTabBar({
  conversations,
  onClose,
  tabs,
  view,
}: {
  readonly conversations: ReadonlyMap<string, Conversation>;
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
  readonly view: ChatView;
}) {
  const { open, isMobile } = useSidebar();
  const navigate = useNavigate();
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const close = (id: ConversationId) => {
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
  return (
    <header className="flex h-10 shrink-0 items-center gap-1.5 pb-1">
      {open && !isMobile ? null : <SidebarToggle />}
      <ChatHomeTab view={view} />
      <ul className="flex min-w-0 items-center gap-1.5">
        {tabs.flatMap((id) => {
          const conversation = conversations.get(id);
          return conversation === undefined
            ? []
            : [
                <ConversationTab
                  active={id === activeId}
                  conversation={conversation}
                  key={id}
                  onClose={() => close(id)}
                />,
              ];
        })}
      </ul>
      <NewMessageTabButton />
    </header>
  );
}
