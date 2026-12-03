import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { MailPage } from "@/components/mail/shell/mail-page";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { homeHead } from "@/lib/site/home-head";
import { prefetchTarget, preloadMail } from "@/mail/data/mail-prefetch";
import { mailView, validateMailSearch } from "@/mail/data/mail-search";
import { DEFAULT_TAB } from "@/mail/inbox/tabs";
import { queryClient } from "@/query-client";
import { requireFeature } from "@/workspace-features/require-feature";

export const Route = createFileRoute("/_authed/")({
  head: homeHead,
  validateSearch: validateMailSearch,
  search: { middlewares: [stripSearchParams({ tab: DEFAULT_TAB })] },
  loaderDeps: ({ search }) => search,
  ssr: false,
  beforeLoad: async ({ context, search }) => {
    await requireFeature(context.session, "gmail");
    if (context.session === "signedIn") {
      prefetchTarget(queryClient, mailView(search));
    }
  },
  loader: async ({ cause, context, deps }) => {
    if (context.session === "signedIn") {
      await deviceCacheReady();
      preloadMail(queryClient, deps, { cause });
    }
  },
  component: InboxRoute,
});

function InboxRoute() {
  const search = Route.useSearch();
  return (
    <MailPage
      compose={search.compose ?? null}
      sendId={search.send ?? null}
      threadId={search.thread ?? null}
      view={mailView(search)}
    />
  );
}
