import { useResizableLayout } from "@avazal/ui/components/ui/resizable";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SidebarProvider } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import type { ReactNode } from "react";
import { DashboardMain } from "@/ledger/components/shell/dashboard-main";
import { DashboardCommandMenu } from "@/ledger/features/command-menu/dashboard-command-menu";
import { OnboardingDialog } from "@/ledger/features/onboarding/onboarding-dialog";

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
  });
  return (
    <SidebarProvider
      className="h-dvh min-h-0 bg-background font-display text-xs/4 antialiased"
      defaultLayout={defaultLayout}
      defaultWidth={SIDEBAR_WIDTH}
      onLayoutChanged={onLayoutChanged}
    >
      <Sidebar>{nav}</Sidebar>
      <DashboardMain>{children}</DashboardMain>
      <DashboardCommandMenu />
      <OnboardingDialog />
    </SidebarProvider>
  );
}
