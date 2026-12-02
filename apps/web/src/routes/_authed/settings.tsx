import { createFileRoute } from "@tanstack/react-router";
import { SettingsShell } from "@/components/settings/layout/settings-shell";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";
import { warmSettings } from "@/settings/warm-settings";

export const Route = createFileRoute("/_authed/settings")({
  codeSplitGroupings: [],
  ssr: false,
  loader: async ({ cause, context }) => {
    if (context.session === "signedIn" && cause !== "stay") {
      await deviceCacheReady();
      warmSettings(queryClient, cause === "preload").catch(() => undefined);
    }
  },
  component: SettingsShell,
});
