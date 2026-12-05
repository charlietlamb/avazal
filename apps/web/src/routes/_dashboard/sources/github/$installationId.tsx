import { createFileRoute } from "@tanstack/react-router";
import { Schema } from "effect";
import { GitHubConnectionPage } from "@/ledger/features/sources/github-connection-page";
import { searchParams } from "@/ledger/lib/search-params";
import {
  githubReposOptions,
  githubStatusOptions,
} from "@/ledger/queries/github-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute(
  "/_dashboard/sources/github/$installationId"
)({
  validateSearch: searchParams({ github: Schema.Literal("connected") }),
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(githubStatusOptions()),
      queryClient.ensureQueryData(githubReposOptions(params.installationId)),
    ]),
  component: GitHubConnectionPage,
});
