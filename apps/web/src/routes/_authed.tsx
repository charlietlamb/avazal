import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Landing } from "@/components/landing/landing";
import { getSession } from "@/lib/get-session";

export const Route = createFileRoute("/_authed")({
  beforeLoad: () => getSession(),
  component: AuthedLayout,
});

function AuthedLayout() {
  const { authenticated } = Route.useRouteContext();
  return authenticated ? (
    <DashboardShell>
      <Outlet />
    </DashboardShell>
  ) : (
    <Landing />
  );
}
