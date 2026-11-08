import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { MailHomeContext } from "@/components/mail/shell/mail-link";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import { SettingsContent } from "@/components/settings/layout/settings-content";
import { SettingsSidebar } from "@/components/settings/layout/settings-sidebar";
import { SettingsTabBar } from "@/components/settings/layout/settings-tab-bar";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import {
  APP_SIDEBAR_STYLE,
  PANEL_ALONE,
  PANEL_JOINED,
  PANEL_SURFACE,
} from "@/components/shell/app-sidebar-style";
import { useTabBarHidden } from "@/tabs/bar/use-tab-bar-hidden";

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

function SettingsColumn({ children }: { readonly children: ReactNode }) {
  const barHidden = useTabBarHidden();
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2",
        barHidden ? "pt-2" : "desktop:pt-(--titlebar-height) pt-1"
      )}
    >
      <SettingsTabBar />
      <SettingsPanel>
        <SettingsContent>{children}</SettingsContent>
      </SettingsPanel>
    </div>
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
            <SettingsSidebar now={now} page={page} user={user} />
            <SettingsColumn>{children}</SettingsColumn>
          </SettingsCommands>
        </AppSidebarProvider>
      </MailUiProvider>
    </MailHomeContext>
  );
}
