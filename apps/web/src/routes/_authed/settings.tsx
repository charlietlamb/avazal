import { createFileRoute } from "@tanstack/react-router";
import { SettingsShell } from "@/components/settings/settings-shell";

export const Route = createFileRoute("/_authed/settings")({
  ssr: false,
  component: SettingsShell,
});
