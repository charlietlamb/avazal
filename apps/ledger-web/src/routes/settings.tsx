import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppFrame } from "@/components/frame/app-frame";
import { SettingsSidebar } from "@/components/sidebar/settings-sidebar";
import { sessionOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/settings")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(sessionOptions()),
  component: SettingsLayout,
});

function SettingsLayout() {
  return (
    <AppFrame>
      <SettingsSidebar />
      <Outlet />
    </AppFrame>
  );
}
