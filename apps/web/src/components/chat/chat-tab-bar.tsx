import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import type { ChatView } from "@/chat/chat-view";
import { useCloseChatTab } from "@/chat/use-close-chat-tab";
import { ChatHomeTab } from "@/components/chat/chat-home-tab";
import { ChatPaneToggle } from "@/components/chat/chat-pane-toggle";
import { ChatTabMenu } from "@/components/chat/chat-tab-menu";
import { ConversationTab } from "@/components/chat/conversation-tab";
import { NewMessageTabButton } from "@/components/chat/new-message/new-message-tab-button";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { TitlebarNav } from "@/components/shell/titlebar-nav";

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
  const sidebarShown = open && !isMobile;
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  const close = useCloseChatTab({ activeId, onClose, tabs });
  return (
    <header
      className={cn(
        "titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1.5 desktop:pr-2 pb-1"
      )}
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle />}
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
      <div className="flex flex-1 items-center justify-end gap-0.5 *:shrink-0">
        <ChatTabMenu activeId={activeId} onClose={onClose} tabs={tabs} />
        <ChatPaneToggle />
      </div>
    </header>
  );
}
