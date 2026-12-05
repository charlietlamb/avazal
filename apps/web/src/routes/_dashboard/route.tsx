import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { AppSidebar } from "@/ledger/components/shell/app-sidebar";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { account } from "@/lib/ledger-account/account";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard")({
  ssr: false,
  beforeLoad: () => dashboardSession(),
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(sessionOptions()),
  component: DashboardLayout,
});

function DashboardLayout() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <DashboardFrame nav={<AppSidebar account={account} />}>
        <Outlet />
      </DashboardFrame>
    </DashboardGate>
  );
}
