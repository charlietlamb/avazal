import type { DocumentId, FileNode } from "@avazal/schema/documents";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import type { ReactNode } from "react";
import { CONNECTABLE } from "@/chat/provider-display";
import { MailAccountMenu } from "@/components/mail/mail-account-menu";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import { SettingsCommands } from "@/components/settings/settings-commands";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppPanel } from "@/components/shell/app-panel";
import { AppRail } from "@/components/shell/app-rail";
import { AppSidebarProvider } from "@/components/shell/app-sidebar-provider";
import { APP_SIDEBAR_STYLE } from "@/components/shell/app-sidebar-style";
import { FilesSidebar } from "@/documents/files-sidebar";
import { FilesTabBar } from "@/documents/files-tab-bar";

export function FilesScreen({
  loading,
  nodes,
  active,
  onSelect,
  onCreate,
  onEmpty,
  user,
  children,
}: {
  readonly loading?: boolean;
  readonly nodes: readonly FileNode[];
  readonly active: DocumentId | null;
  readonly onSelect: (node: FileNode) => void;
  readonly onCreate: (kind: "file" | "folder") => void;
  readonly onEmpty: () => void;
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
          <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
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
            bar={
              <FilesTabBar
                activeId={active}
                onEmpty={onEmpty}
                onNew={() => onCreate("file")}
              />
            }
          >
            {children}
          </AppPanel>
        </AppSidebarProvider>
      </SettingsCommands>
    </MailUiProvider>
  );
}
