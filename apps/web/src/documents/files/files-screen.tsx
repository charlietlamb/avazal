import type { DocumentId, FileNode } from "@avazal/schema/documents/documents";
import { PanelToaster } from "@avazal/ui/components/toast/sonner";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import type { ReactNode } from "react";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import { SettingsCommands } from "@/components/settings/layout/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { AppRail } from "@/components/shell/rail/app-rail";
import { FilesSidebar } from "@/documents/files/files-sidebar";
import { FilesTabBar } from "@/documents/files/files-tab-bar";

export function FilesScreen({
  loading,
  nodes,
  active,
  onSelect,
  onCreate,
  tab,
  user,
  children,
}: {
  readonly loading?: boolean;
  readonly nodes: readonly FileNode[];
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly onCreate: (kind: "file" | "folder") => void;
  readonly tab: string | null;
  readonly user: SidebarUserInfo | null;
  readonly children: ReactNode;
}) {
  return (
    <MailUiProvider>
      <SettingsCommands>
        <AppSidebarProvider
          className="h-svh min-h-0 bg-background text-xs"
          style={APP_SIDEBAR_STYLE}
        >
          <Sidebar>
            <div className="flex h-full">
              <AppRail
                account={<MailAccountMenu user={user} />}
                active="files"
                now={new Date()}
                plus={null}
                provider={CONNECTABLE}
              />
              <FilesSidebar
                active={active}
                loading={loading}
                nodes={nodes}
                onCreate={onCreate}
                onSelect={onSelect}
              />
            </div>
          </Sidebar>
          <AppPanel
            bar={<FilesTabBar activeId={tab} />}
            overlay={<PanelToaster />}
          >
            {children}
          </AppPanel>
        </AppSidebarProvider>
      </SettingsCommands>
    </MailUiProvider>
  );
}
