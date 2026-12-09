import { useResizableLayout } from "@avazal/ui/components/ui/resizable";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import type { ReactNode } from "react";
import { DashboardMain } from "@/ledger/components/shell/dashboard-main";
import { DashboardShortcuts } from "@/ledger/components/shell/dashboard-shortcuts";
import { layoutStorage } from "@/ledger/lib/layout-storage";

const SIDEBAR_WIDTH = 232;

export function DashboardFrame({
  children,
  nav,
}: {
  readonly children: ReactNode;
  readonly nav: ReactNode;
}) {
  const { defaultLayout, onLayoutChanged } = useResizableLayout({
    id: "avazal:dashboard-sidebar",
    panelIds: ["sidebar", "main"],
    onlySaveAfterUserInteractions: true,
    storage: layoutStorage,
  });
  return (
    <SidebarProvider
      className="h-dvh min-h-0 bg-background font-display text-xs/4 antialiased"
      defaultLayout={defaultLayout}
      defaultWidth={SIDEBAR_WIDTH}
      onLayoutChanged={onLayoutChanged}
    >
      <DashboardShortcuts />
      <Sidebar>{nav}</Sidebar>
      <DashboardMain>{children}</DashboardMain>
    </SidebarProvider>
  );
}
