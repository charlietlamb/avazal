import {
  carriesSignInError,
  SIGN_IN_ERROR_PARAM,
} from "@avazal/schema/public/workspace-path";
import { ClientOnly, createFileRoute, redirect } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { Landing } from "@/components/landing/landing";
import { showsSampleData } from "@/ledger/api/ledger";
import { AppSidebar } from "@/ledger/components/shell/app-sidebar";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";
import { LogPage } from "@/ledger/features/log/log-page";
import {
  toLogFilters,
  validateLogSearch,
} from "@/ledger/features/log/log-search";
import { logEventsOptions } from "@/ledger/queries/log-queries";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { state } from "@/lib/auth/session-state";
import { desktop } from "@/lib/desktop/desktop";
import { account } from "@/lib/ledger-account/account";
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
  loader: ({ context, deps }) =>
    typeof window !== "undefined" &&
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(sessionOptions()),
      queryClient.ensureInfiniteQueryData(
        logEventsOptions(toLogFilters(deps.search))
      ),
      showsSampleData && queryClient.ensureQueryData(sourcesOptions()),
      showsSampleData && queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: Home,
});

function Home() {
  const { session } = Route.useRouteContext();
  return (
    <DashboardGate session={session} signedOut={<Landing />}>
      <ClientOnly>
        <DashboardFrame nav={<AppSidebar account={account} />}>
          <LogPage />
        </DashboardFrame>
      </ClientOnly>
    </DashboardGate>
  );
}
