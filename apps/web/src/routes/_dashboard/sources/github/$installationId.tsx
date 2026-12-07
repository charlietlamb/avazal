import { createFileRoute, redirect } from "@tanstack/react-router";
import { Schema } from "effect";
import { recordGitHubReturn } from "@/ledger/features/onboarding/relay-return";
import { GitHubConnectionPage } from "@/ledger/features/sources/github-connection-page";
import { searchParams } from "@/ledger/lib/search-params";
import {
  githubReposOptions,
  githubStatusOptions,
} from "@/ledger/queries/github-queries";
import { queryClient } from "@/query-client";

const validateSearch = searchParams({ github: Schema.Literal("connected") });

export const Route = createFileRoute(
  "/_dashboard/sources/github/$installationId"
)({
  validateSearch,
  beforeLoad: ({ params, search }) => {
    if (
      search.github === "connected" &&
      recordGitHubReturn(params.installationId)
    ) {
      throw redirect({ href: "/sources", replace: true });
    }
  },
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(githubStatusOptions()),
      queryClient.ensureQueryData(githubReposOptions(params.installationId)),
    ]),
  component: GitHubConnectionPage,
});
