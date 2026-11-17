import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { Link, useRouterState } from "@tanstack/react-router";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { railCount } from "@/components/shell/rail/rail-spaces";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { startAddAccount } from "@/errors/show-error-toast";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";
import { inboxNeedsReply } from "@/mail/inbox/inbox-needs-reply";
import { sectionAtPath } from "@/settings/settings-sections";
import { useSettingsGroups } from "@/settings/use-settings-groups";
import { useChatRailUnread } from "@/tabs/unread/use-chat-rail-unread";

export function SettingsSidebar({
  now,
  page,
  user,
}: {
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
}) {
  const chatUnread = useChatRailUnread();
  const groups = useSettingsGroups();
  const current = useRouterState({
    select: (state) => sectionAtPath(state.location.pathname)?.id ?? null,
  });
  return (
    <Sidebar>
      <div className="flex h-full">
        <AppRail
          account={<MailAccountMenu user={user} />}
          active={null}
          now={now}
          plus={
            <RailPlusButton label="Add account" onClick={startAddAccount} />
          }
          provider={CONNECTABLE}
          unread={{ chat: chatUnread, mail: railCount(inboxNeedsReply(page)) }}
        />
        <nav
          aria-label="Settings"
          className={SIDEBAR_PANEL}
          data-design="settings-sidebar"
        >
          <div className="titlebar flex h-9 shrink-0 items-center justify-between gap-2 px-2">
            <span className="px-2 font-semibold text-ink text-label leading-4">
              Settings
            </span>
            <SidebarToggle />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1.5 pb-4">
            {groups.map((group) => (
              <section className="flex flex-col gap-px" key={group.label}>
                <h2 className="flex h-7 shrink-0 items-center px-2 font-medium text-ink-faint text-xs">
                  {group.label}
                </h2>
                <SidebarMenu className="gap-px">
                  {group.items.map((item) => (
                    <SidebarItem key={item.id}>
                      <SidebarItem.Button
                        active={item.id === current}
                        render={
                          <Link
                            {...PRESS_NAVIGATE}
                            preload="viewport"
                            to={item.to}
                          />
                        }
                      >
                        <SidebarItem.Label>{item.label}</SidebarItem.Label>
                      </SidebarItem.Button>
                    </SidebarItem>
                  ))}
                </SidebarMenu>
              </section>
            ))}
          </div>
        </nav>
      </div>
    </Sidebar>
  );
}
