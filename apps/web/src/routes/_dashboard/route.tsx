import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { AppSidebar } from "@/ledger/components/shell/app-sidebar";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { currentSession } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard")({
  ssr: false,
  beforeLoad: () => currentSession(),
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(sessionOptions()),
  component: DashboardLayout,
});

function DashboardLayout() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <DashboardFrame nav={<AppSidebar />}>
        <Outlet />
      </DashboardFrame>
    </DashboardGate>
  );
}
