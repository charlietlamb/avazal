import type { ChatView } from "@/chat/chat-view";
import { ChatHomeTab } from "@/components/chat/chat-home-tab";
import { ChatPaneToggle } from "@/components/chat/chat-pane-toggle";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { MailHomeContext } from "@/components/mail/mail-link";
import { NewTabButton } from "@/components/tabs/new-tab-button";
import { TabBar } from "@/components/tabs/tab-bar";
import { CHAT_HOME_TAB } from "@/tabs/tab-model";
import type { TabActions } from "@/tabs/use-tab-actions";

export function ChatTabBar({
  actions,
  view,
}: {
  readonly actions: TabActions;
  readonly view: ChatView;
}) {
  return (
    <MailHomeContext value="/">
      <TabBar
        actions={actions}
        activeId={
          view.kind === "conversation" ? view.conversationId : CHAT_HOME_TAB.id
        }
        home={<ChatHomeTab view={view} />}
        newTab={<NewTabButton label="New message" onClick={openNewMessage} />}
        pane={<ChatPaneToggle />}
      />
    </MailHomeContext>
  );
}
