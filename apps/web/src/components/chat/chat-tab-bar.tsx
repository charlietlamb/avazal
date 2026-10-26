import type { ConversationId } from "@avazal/schema/chat-ids";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import type { ChatView } from "@/chat/chat-view";
import { ChatHomeTab } from "@/components/chat/chat-home-tab";
import { ChatPaneToggle } from "@/components/chat/chat-pane-toggle";
import { ChatTabMenu } from "@/components/chat/chat-tab-menu";
import { NewMessageTabButton } from "@/components/chat/new-message/new-message-tab-button";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { ThreadTabs } from "@/components/shell/thread-tabs";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";

export function ChatTabBar({
  onClose,
  tabs,
  view,
}: {
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
  readonly view: ChatView;
}) {
  const { open, isMobile } = useSidebar();
  const sidebarShown = open && !isMobile;
  const activeId = view.kind === "conversation" ? view.conversationId : null;
  return (
    <header
      className="titlebar titlebar-strip flex h-10 shrink-0 items-center gap-1.5 desktop:pr-2 pb-1"
      data-tab-strip=""
    >
      <TitlebarNav />
      {sidebarShown ? null : <SidebarToggle />}
      <ChatHomeTab view={view} />
      <MailHomeContext value="/">
        <MailUiProvider>
          <ThreadTabs
            activeId={activeId}
            composing={false}
            newTab={<NewMessageTabButton />}
            section={null}
            send={null}
          />
        </MailUiProvider>
      </MailHomeContext>
      <div className="flex flex-1 items-center justify-end gap-0.5 *:shrink-0">
        <UpdateButton />
        <ChatTabMenu activeId={activeId} onClose={onClose} tabs={tabs} />
        <ChatPaneToggle />
      </div>
    </header>
  );
}
