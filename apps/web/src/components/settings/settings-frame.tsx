import type { InboxPage } from "@avazal/schema/mail";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar-provider";
import { type ReactNode, useState } from "react";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/settings-commands";
import { SettingsContent } from "@/components/settings/settings-content";
import { SettingsNav } from "@/components/settings/settings-nav";
import { SettingsTopBar } from "@/components/settings/settings-top-bar";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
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
        <SidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <SettingsCommands>
            <MailSidebar now={now} page={page} user={user} view={null} />
            <div className="flex min-w-0 flex-1 flex-col desktop:pt-10 pr-2 pb-2 md:peer-data-[state=collapsed]:pl-2">
              <SettingsTopBar />
              <main className="flex min-h-0 flex-1 overflow-clip rounded-panel border-border border-thin bg-panel shadow-panel">
                <SettingsNav />
                <SettingsContent>{children}</SettingsContent>
              </main>
            </div>
          </SettingsCommands>
        </SidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
