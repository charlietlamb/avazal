import { createFileRoute, redirect } from "@tanstack/react-router";
import { DEFAULT_SETTINGS_PATH } from "@/settings/settings-sections";

export const Route = createFileRoute("/_authed/settings/")({
  beforeLoad: () => {
    throw redirect({ to: DEFAULT_SETTINGS_PATH, replace: true });
  },
});
