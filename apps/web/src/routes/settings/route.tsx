import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { AccountContext } from "@/ledger/api/account-context";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";
import { SettingsSidebar } from "@/ledger/components/shell/settings-sidebar";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { account } from "@/lib/ledger-account/account";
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
      <AccountContext value={account}>
        <DashboardFrame nav={<SettingsSidebar />}>
          <Outlet />
        </DashboardFrame>
      </AccountContext>
    </DashboardGate>
  );
}
