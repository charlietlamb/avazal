import { createFileRoute } from "@tanstack/react-router";
import { GitHubConnectionPage } from "@/ledger/features/sources/github-connection-page";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute(
  "/_dashboard/sources/github/$installationId"
)({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(githubStatusOptions()),
  component: GitHubConnectionPage,
});
