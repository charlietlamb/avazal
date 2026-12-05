import { createFileRoute } from "@tanstack/react-router";
import { GitHubConnectionPage } from "@/ledger/features/sources/github-connection-page";
import {
  githubReposOptions,
  githubStatusOptions,
} from "@/ledger/queries/github-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute(
  "/_dashboard/sources/github/$installationId"
)({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(githubStatusOptions()),
      queryClient.ensureQueryData(githubReposOptions(params.installationId)),
    ]),
  component: GitHubConnectionPage,
});
