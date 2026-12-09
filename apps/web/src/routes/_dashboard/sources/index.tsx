import { createFileRoute, redirect } from "@tanstack/react-router";
import { recordRelayReturn } from "@/ledger/features/onboarding/relay-return";
import { followGmail } from "@/ledger/features/sources/gmail-return";
import {
  SETUP_PROVIDERS,
  showSetupToasts,
} from "@/ledger/features/sources/setup-toasts";
import { SourcesPage } from "@/ledger/features/sources/sources-page";
import {
  githubUpdateHref,
  validateSourcesSearch,
} from "@/ledger/features/sources/sources-search";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";
import { connectGmail } from "@/lib/auth/auth-linking";
import { queryClient } from "@/query-client";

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
    if (context.session === "signedIn" && search.gmail !== undefined) {
      followGmail(search.gmail, connectGmail);
      throw redirect({
        to: "/sources",
        search: { ...search, gmail: undefined },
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
          team: undefined,
          ...(relayed ? { source: undefined, via: undefined } : {}),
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
    ]),
  component: SourcesPage,
});
