import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Suspense } from "react";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { LedgerNav } from "@/components/dashboard/ledger-nav";
import { PanelPending } from "@/ledger/components/panel/panel-pending";
import { DashboardLayout } from "@/ledger/components/shell/dashboard-layout";
import { DashboardPending } from "@/ledger/components/shell/dashboard-pending";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard")({
  ssr: false,
  beforeLoad: () => dashboardSession(),
  loader: ({ context }) => {
    if (context.session === "signedIn") {
      queryClient.prefetchQuery(sessionOptions());
    }
  },
  pendingComponent: () => <DashboardPending nav={<LedgerNav />} />,
  component: DashboardRoute,
});

function DashboardRoute() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <DashboardLayout nav={<LedgerNav />}>
        <Suspense fallback={<PanelPending />}>
          <Outlet />
        </Suspense>
      </DashboardLayout>
    </DashboardGate>
  );
}
