import type { InboxPage } from "@avazal/schema/mail";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { MailHomeContext } from "@/components/mail/mail-link";
import { MailSidebar } from "@/components/mail/mail-sidebar";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/settings-commands";
import { SettingsContent } from "@/components/settings/settings-content";
import { SettingsNav } from "@/components/settings/settings-nav";
import { SettingsTopBar } from "@/components/settings/settings-top-bar";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import {
  APP_SIDEBAR_STYLE,
  PANEL_ALONE,
  PANEL_JOINED,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";

function SettingsPanel({ children }: { readonly children: ReactNode }) {
  const { open, isMobile } = useSidebar();
  return (
    <main
      className={cn(
        PANEL_SURFACE,
        open && !isMobile ? PANEL_JOINED : PANEL_ALONE
      )}
    >
      {children}
    </main>
  );
}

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
            <MailSidebar now={now} page={page} user={user} view={null} />
            <div className="flex min-w-0 flex-1 flex-col desktop:pt-(--titlebar-height) pt-1 pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2">
              <SettingsTopBar />
              <SettingsPanel>
                <SettingsNav />
                <SettingsContent>{children}</SettingsContent>
              </SettingsPanel>
            </div>
          </SettingsCommands>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
