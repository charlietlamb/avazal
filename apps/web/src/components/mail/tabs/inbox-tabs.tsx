import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { HomeTab } from "@/components/chat/home/home-tab";
import { HomeTabBar } from "@/components/chat/home/home-tab-bar";
import { MailLink } from "@/components/mail/shell/mail-link";
import { TAB_ORDER, TABS } from "@/mail/inbox/tabs";
import type { TabView } from "@/mail/state/mail-view";

export function InboxTabs({
  page,
  view,
}: {
  readonly page: InboxPage | null;
  readonly view: TabView;
}) {
  return (
    <HomeTabBar label="Inbox">
      {TAB_ORDER.map((tab) => (
        <HomeTab
          active={view.tab === tab}
          count={page?.counts[tab] ?? null}
          key={tab}
          link={<MailLink go={{ tab, mailbox: view.mailbox }} />}
        >
          {TABS[tab].label}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
