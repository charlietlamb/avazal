import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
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
    <MailHomeContext value={WORKSPACE_PATHS.home}>
      <MailUiProvider>
        <AppSidebarProvider>
          <SettingsCommands>
            <SettingsSidebar now={now} page={page} user={user} />
            <AppPanel
              bar={<SettingsTabBar />}
              surfaceClassName='has-[[data-design="trigger-pane"]]:rounded-none has-[[data-design="trigger-pane"]]:border-0 has-[[data-design="trigger-pane"]]:bg-transparent'
            >
              <SettingsContent>{children}</SettingsContent>
            </AppPanel>
          </SettingsCommands>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
