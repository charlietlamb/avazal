import {
  carriesSignInError,
  SIGN_IN_ERROR_PARAM,
} from "@avazal/schema/public/workspace-path";
import { ClientOnly, createFileRoute, redirect } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { LedgerNav } from "@/components/dashboard/ledger-nav";
import { Landing } from "@/components/landing/landing";
import { showsSampleData } from "@/ledger/api/ledger";
import { DashboardLayout } from "@/ledger/components/shell/dashboard-layout";
import { DashboardPending } from "@/ledger/components/shell/dashboard-pending";
import { LogPage } from "@/ledger/features/log/log-page";
import {
  toLogFilters,
  validateLogSearch,
} from "@/ledger/features/log/log-search";
import { logEventsOptions, refreshLogHead } from "@/ledger/queries/log-queries";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { state } from "@/lib/auth/session-state";
import { desktop } from "@/lib/desktop/desktop";
import { homeHead } from "@/lib/site/home-head";
import { queryClient } from "@/query-client";

const signInError = (search: Record<string, unknown>) => {
  const error = search[SIGN_IN_ERROR_PARAM];
  return typeof error === "string" ? { [SIGN_IN_ERROR_PARAM]: error } : {};
};

export const Route = createFileRoute("/")({
  head: homeHead,
  validateSearch: (search: Record<string, unknown>) => ({
    ...validateLogSearch(search),
    ...signInError(search),
  }),
  beforeLoad: ({ location }) => {
    if (carriesSignInError(location.searchStr)) {
      return state("signedOut");
    }
    if (desktop !== null) {
      throw redirect({
        to: "/w",
        search: location.search,
        hash: location.hash,
        replace: true,
      });
    }
    return dashboardSession();
  },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ cause, context, deps }) => {
    if (typeof window === "undefined" || context.session !== "signedIn") {
      return;
    }
    queryClient.prefetchQuery(sessionOptions());
    if (showsSampleData) {
      queryClient.prefetchQuery(sourcesOptions());
      queryClient.prefetchQuery(peopleOptions());
    }
    const filters = toLogFilters(deps.search);
    const events = logEventsOptions(filters);
    if (cause === "stay") {
      return queryClient.ensureInfiniteQueryData(events);
    }
    if (cause === "enter") {
      refreshLogHead(queryClient, filters);
    }
    queryClient.prefetchInfiniteQuery(events);
  },
  component: Home,
});

function Home() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session} signedOut={<Landing />}>
      <ClientOnly fallback={<DashboardPending nav={<LedgerNav />} />}>
        <DashboardLayout nav={<LedgerNav />}>
          <LogPage />
        </DashboardLayout>
      </ClientOnly>
    </DashboardGate>
  );
}
