import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";
import { SettingsSidebar } from "@/ledger/components/shell/settings-sidebar";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings")({
  ssr: false,
  beforeLoad: () => dashboardSession(),
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(sessionOptions()),
  component: SettingsLayout,
});

function SettingsLayout() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session}>
      <DashboardFrame nav={<SettingsSidebar />}>
        <Outlet />
      </DashboardFrame>
    </DashboardGate>
  );
}
