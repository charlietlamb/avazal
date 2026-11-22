import { ChatPaneToggle } from "@/components/chat/shell/chat-pane-toggle";
import { MailHomeContext } from "@/components/mail/shell/mail-link";
import { TabBar } from "@/components/tabs/strip/tab-bar";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import { CHAT_HOME_TAB } from "@/tabs/store/tab-schema";

export function ChatTabBar({
  actions,
  activeId,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
}) {
  return (
    <MailHomeContext value="/">
      <TabBar
        actions={actions}
        activeId={activeId ?? CHAT_HOME_TAB.id}
        pane={<ChatPaneToggle />}
      />
    </MailHomeContext>
  );
}
