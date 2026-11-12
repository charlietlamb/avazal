import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { type ReactNode, useState } from "react";
import { MailHomeContext } from "@/components/mail/shell/mail-link";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import { SettingsContent } from "@/components/settings/layout/settings-content";
import { SettingsSidebar } from "@/components/settings/layout/settings-sidebar";
import { SettingsTabBar } from "@/components/settings/layout/settings-tab-bar";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";

export function SettingsFrame({
  children,
  page,
  user,
}: {
  readonly children: ReactNode;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
}) {
  const [now] = useState(() => new Date());
  return (
    <MailHomeContext value="/">
      <MailUiProvider>
        <AppSidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <SettingsCommands>
            <SettingsSidebar now={now} page={page} user={user} />
            <AppPanel bar={<SettingsTabBar />}>
              <SettingsContent>{children}</SettingsContent>
            </AppPanel>
          </SettingsCommands>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
