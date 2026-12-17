import { createFileRoute, redirect } from "@tanstack/react-router";
import { loadLog } from "@/components/dashboard/load-log";
import { LogPage } from "@/ledger/features/log/log-page";
import { validateLogSearch } from "@/ledger/features/log/log-search";
import { demoSite } from "@/lib/site/demo-site";

export const Route = createFileRoute("/_dashboard/log")({
  validateSearch: validateLogSearch,
  beforeLoad: ({ search, location }) => {
    if (demoSite) {
      throw redirect({ to: "/", search, hash: location.hash, replace: true });
    }
  },
  loaderDeps: ({ search }) => ({ search }),
  loader: ({ cause, context, deps }) =>
    loadLog(cause, context.session, deps.search),
  component: LogPage,
});
