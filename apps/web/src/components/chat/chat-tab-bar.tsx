import type { ChatView } from "@/chat/chat-view";
import { ChatHomeTab } from "@/components/chat/chat-home-tab";
import { ChatPaneToggle } from "@/components/chat/chat-pane-toggle";
import { ChatTabMenu } from "@/components/chat/chat-tab-menu";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import { MailHomeContext } from "@/components/mail/mail-link";
import { NewTabButton } from "@/components/tabs/new-tab-button";
import { TabBar } from "@/components/tabs/tab-bar";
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
        activeId={view.kind === "conversation" ? view.conversationId : null}
        home={<ChatHomeTab view={view} />}
        more={<ChatTabMenu actions={actions} />}
        newTab={<NewTabButton label="New message" onClick={openNewMessage} />}
        pane={<ChatPaneToggle />}
      />
    </MailHomeContext>
  );
}
