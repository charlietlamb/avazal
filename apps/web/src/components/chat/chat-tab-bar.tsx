import type { ChatView } from "@/chat/chat-view";
import { ChatPaneToggle } from "@/components/chat/chat-pane-toggle";
import { MailHomeContext } from "@/components/mail/mail-link";
import { TabBar } from "@/components/tabs/tab-bar";
import { CHAT_HOME_TAB } from "@/tabs/tab-schema";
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
        pane={<ChatPaneToggle />}
      />
    </MailHomeContext>
  );
}
