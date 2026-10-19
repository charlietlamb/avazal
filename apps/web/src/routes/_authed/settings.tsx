import { createFileRoute, Outlet } from "@tanstack/react-router";
import { SettingsLayout } from "@/components/settings/settings-layout";

export const Route = createFileRoute("/_authed/settings")({
  component: Settings,
});

function Settings() {
  return (
    <SettingsLayout>
      <Outlet />
    </SettingsLayout>
  );
}
