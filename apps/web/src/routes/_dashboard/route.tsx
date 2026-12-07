import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { LedgerNav } from "@/components/dashboard/ledger-nav";
import { SessionPending } from "@/components/dashboard/session-pending";
import { PanelPending } from "@/ledger/components/panel/panel-pending";
import { DashboardLayout } from "@/ledger/components/shell/dashboard-layout";
import { LayoutMotion } from "@/ledger/components/shell/layout-motion";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { animateLayout } from "@/panes/pane-motion";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard")({
  ssr: false,
  beforeLoad: () => dashboardSession(),
  loader: ({ context }) => {
    if (context.session === "signedIn") {
      queryClient.prefetchQuery(sessionOptions());
    }
  },
  pendingComponent: () => <SessionPending nav={<LedgerNav />} />,
  component: DashboardRoute,
});

function DashboardRoute() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <LayoutMotion value={animateLayout}>
        <DashboardLayout nav={<LedgerNav />}>
          <Suspense fallback={<PanelPending />}>
            <Outlet />
          </Suspense>
        </DashboardLayout>
      </LayoutMotion>
    </DashboardGate>
  );
}
