import {
  carriesSignInError,
  SIGN_IN_ERROR_PARAM,
} from "@avazal/schema/public/workspace-path";
import { ClientOnly, createFileRoute, redirect } from "@tanstack/react-router";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { LedgerNav } from "@/components/dashboard/ledger-nav";
import { loadLog } from "@/components/dashboard/load-log";
import { Landing } from "@/components/landing/landing";
import { DashboardLayout } from "@/ledger/components/shell/dashboard-layout";
import { DashboardPending } from "@/ledger/components/shell/dashboard-pending";
import { LogPage } from "@/ledger/features/log/log-page";
import { validateLogSearch } from "@/ledger/features/log/log-search";
import { dashboardSession } from "@/lib/auth/dashboard-session";
import { state } from "@/lib/auth/session-state";
import { desktop } from "@/lib/desktop/desktop";
import { demoSite } from "@/lib/site/demo-site";
import { homeHead } from "@/lib/site/home-head";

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
  beforeLoad: async ({ location }) => {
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
    const session = await dashboardSession();
    if (!demoSite && session.session === "signedIn") {
      const search = validateLogSearch(location.search);
      if (Object.values(search).some((value) => value !== undefined)) {
        throw redirect({
          to: "/log",
          search,
          hash: location.hash,
          replace: true,
        });
      }
      throw redirect({ to: "/w/chat", hash: location.hash, replace: true });
    }
    return session;
  },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ cause, context, deps }) =>
    demoSite ? loadLog(cause, context.session, deps.search) : undefined,
  component: Home,
});

function Home() {
  const { session } = Route.useRouteContext();
  const landing = <Landing />;
  return (
    <DashboardGate session={session} signedOut={landing}>
      {demoSite ? (
        <ClientOnly fallback={<DashboardPending nav={<LedgerNav />} />}>
          <DashboardLayout nav={<LedgerNav />}>
            <LogPage />
          </DashboardLayout>
        </ClientOnly>
      ) : (
        landing
      )}
    </DashboardGate>
  );
}
