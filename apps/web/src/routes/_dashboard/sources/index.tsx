import { createFileRoute, redirect } from "@tanstack/react-router";
import { recordRelayReturn } from "@/ledger/features/onboarding/relay-return";
import {
  SETUP_PROVIDERS,
  showGitHubStatusFailure,
  showSetupToasts,
} from "@/ledger/features/sources/setup-toasts";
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

const loadGitHubStatus = (): Promise<unknown> =>
  queryClient
    .fetchQuery(githubStatusOptions())
    .catch(() => showGitHubStatusFailure(loadGitHubStatus));

export const Route = createFileRoute("/_dashboard/sources/")({
  validateSearch: validateSourcesSearch,
  beforeLoad: ({ context, search }) => {
    if (context.session === "signedIn" && search.installation !== undefined) {
      throw redirect({
        href: githubUpdateHref(search.installation),
        reloadDocument: true,
        replace: true,
      });
    }
    if (SETUP_PROVIDERS.some((provider) => search[provider])) {
      const relayed = recordRelayReturn(search);
      if (!relayed) {
        showSetupToasts(search);
      }
      throw redirect({
        to: "/sources",
        search: {
          ...search,
          github: undefined,
          slack: undefined,
          linear: undefined,
          ...(relayed ? { source: undefined, organization: undefined } : {}),
        },
        replace: true,
      });
    }
  },
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(sourcesOptions()),
      queryClient.ensureQueryData(sourceCatalogOptions()),
      loadGitHubStatus(),
    ]),
  component: SourcesPage,
});
