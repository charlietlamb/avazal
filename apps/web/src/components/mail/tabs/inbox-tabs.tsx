import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { cn } from "@avazal/ui/lib/utils";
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
    <HomeTabBar className="px-4" label="Inbox" size="sm">
      {TAB_ORDER.map((tab) => (
        <HomeTab
          active={view.tab === tab}
          className="gap-1.25 text-label leading-4.5"
          count={page?.counts[tab] ?? null}
          countClassName={cn(
            "w-auto text-left text-xs leading-4",
            view.tab === tab && "text-ink-faint"
          )}
          key={tab}
          link={<MailLink go={{ tab, mailbox: view.mailbox }} />}
        >
          {TABS[tab].label}
        </HomeTab>
      ))}
    </HomeTabBar>
  );
}
