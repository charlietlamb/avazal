import { createFileRoute, redirect } from "@tanstack/react-router";
import { SourcesPage } from "@/ledger/features/sources/sources-page";
import {
  githubUpdateHref,
  validateSourcesSearch,
} from "@/ledger/features/sources/sources-search";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/sources/")({
  validateSearch: validateSourcesSearch,
  beforeLoad: ({ context, search }) => {
    if (
      context.session === "signedIn" &&
      search.installation !== undefined &&
      search.github === undefined
    ) {
      throw redirect({
        href: githubUpdateHref(search.installation),
        reloadDocument: true,
        replace: true,
      });
    }
  },
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(sourcesOptions()),
      queryClient.ensureQueryData(sourceCatalogOptions()),
      queryClient.prefetchQuery(githubStatusOptions()),
    ]),
  component: SourcesPage,
});
