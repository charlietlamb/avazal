import { createFileRoute } from "@tanstack/react-router";
import { SettingsShell } from "@/components/settings/layout/settings-shell";
import { queryClient } from "@/query-client";
import { warmSettings } from "@/settings/warm-settings";

export const Route = createFileRoute("/_authed/settings")({
  ssr: false,
  loader: ({ cause, context }) => {
    if (context.session === "signedIn" && cause !== "stay") {
      warmSettings(queryClient).catch(() => undefined);
    }
  },
  component: SettingsShell,
});
