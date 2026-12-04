import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Link, useRouterState } from "@tanstack/react-router";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { railCount } from "@/components/shell/rail/rail-spaces";
import { SidebarToggle } from "@/components/shell/sidebar-toggle";
import { startAddAccount } from "@/errors/show-error-toast";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";
import { inboxUnread } from "@/mail/inbox/inbox-unread";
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
  const { groups, loading } = useSettingsGroups();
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
          unread={{ chat: chatUnread, mail: railCount(inboxUnread(page)) }}
        />
        <PanelFrame.Sidebar
          aria-label="Settings"
          data-design="settings-sidebar"
          render={<nav />}
        >
          <SettingsFrame.NavHeader title="Settings">
            <SidebarToggle />
          </SettingsFrame.NavHeader>
          <SettingsFrame.NavBody>
            <SkeletonScope key={String(loading)} loading={loading}>
              {groups.map((group) => (
                <SettingsFrame.NavGroup key={group.label} label={group.label}>
                  {group.items.map((item) => (
                    <SidebarItem key={item.id}>
                      <SidebarItem.Button
                        active={item.id === current}
                        render={<Link {...PRESS_NAVIGATE} to={item.to} />}
                      >
                        <SidebarItem.Label>{item.label}</SidebarItem.Label>
                      </SidebarItem.Button>
                    </SidebarItem>
                  ))}
                </SettingsFrame.NavGroup>
              ))}
            </SkeletonScope>
          </SettingsFrame.NavBody>
        </PanelFrame.Sidebar>
      </div>
    </Sidebar>
  );
}
