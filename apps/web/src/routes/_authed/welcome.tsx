import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { workspacesQuery } from "@/chat/data/chat-queries";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { ConnectedStep } from "@/components/onboarding/connected-step";
import { GoogleStep } from "@/components/onboarding/google-step";
import { SlackStep } from "@/components/onboarding/slack-step";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { validateWelcomeSearch } from "@/onboarding/welcome-search";
import { queryClient } from "@/query-client";
import { mailboxesQuery } from "@/settings/api/settings-queries";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";
import { workspaceFeaturesQuery } from "@/workspace-features/workspace-features-queries";

export const Route = createFileRoute("/_authed/welcome")({
  ssr: false,
  validateSearch: validateWelcomeSearch,
  loader: async ({ context }) => {
    if (context.session !== "signedIn") {
      return;
    }
    await deviceCacheReady();
    await Promise.allSettled([
      queryClient.ensureQueryData(workspacesQuery),
      queryClient.ensureQueryData(mailboxesQuery),
      queryClient.ensureQueryData(workspaceFeaturesQuery),
    ]);
  },
  component: WelcomeRoute,
});

function WelcomeRoute() {
  const { step } = Route.useSearch();
  const workspaces = useQuery(workspacesQuery);
  const connection = selectConnection(workspaces.data ?? [], undefined);
  const { google } = useWorkspaceFeatures();
  if (step === "google" && google) {
    return <GoogleStep />;
  }
  return connection === null ? (
    <SlackStep />
  ) : (
    <ConnectedStep connection={connection} />
  );
}
