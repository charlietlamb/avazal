import type { ChatView } from "@/chat/view/chat-view";
import { ChatPaneToggle } from "@/components/chat/shell/chat-pane-toggle";
import { MailHomeContext } from "@/components/mail/shell/mail-link";
import { TabBar } from "@/components/tabs/strip/tab-bar";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import { CHAT_HOME_TAB } from "@/tabs/store/tab-schema";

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
