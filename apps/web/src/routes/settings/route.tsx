import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { SessionPending } from "@/components/dashboard/session-pending";
import { AccountContext } from "@/ledger/api/account-context";
import { PanelPending } from "@/ledger/components/panel/panel-pending";
import { DashboardLayout } from "@/ledger/components/shell/dashboard-layout";
import { LayoutMotion } from "@/ledger/components/shell/layout-motion";
import { SettingsSidebar } from "@/ledger/components/shell/settings-sidebar";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { account } from "@/lib/ledger-account/account";
import { animateLayout } from "@/panes/pane-motion";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings")({
  ssr: false,
  beforeLoad: () => dashboardSession(),
  loader: ({ context }) => {
    if (context.session === "signedIn") {
      queryClient.prefetchQuery(sessionOptions());
    }
  },
  pendingComponent: () => <SessionPending nav={<SettingsSidebar />} />,
  component: SettingsLayout,
});

function SettingsLayout() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <AccountContext value={account}>
        <LayoutMotion value={animateLayout}>
          <DashboardLayout nav={<SettingsSidebar />}>
            <Suspense fallback={<PanelPending />}>
              <Outlet />
            </Suspense>
          </DashboardLayout>
        </LayoutMotion>
      </AccountContext>
    </DashboardGate>
  );
}
