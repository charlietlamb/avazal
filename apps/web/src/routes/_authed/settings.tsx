import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export const Route = createFileRoute("/_authed/settings")({
  component: Settings,
});

function Settings() {
  return (
    <DashboardShell>
      <Outlet />
    </DashboardShell>
  );
}
