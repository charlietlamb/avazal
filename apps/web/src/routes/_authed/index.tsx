import { createFileRoute } from "@tanstack/react-router";
import { MailPage } from "@/components/mail/shell/mail-page";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { prefetchTarget, preloadMail } from "@/mail/data/mail-prefetch";
import { mailView, validateMailSearch } from "@/mail/data/mail-search";
import { queryClient } from "@/query-client";
import { requireFeature } from "@/workspace-features/require-feature";

export const Route = createFileRoute("/_authed/")({
  beforeLoad: async ({ context, search }) => {
    if (context.session === "signedIn") {
      await deviceCacheReady();
      prefetchTarget(queryClient, mailView(search));
    }
    await requireFeature(context.session, "gmail");
  },
  validateSearch: validateMailSearch,
  ssr: false,
  loaderDeps: ({ search }) => search,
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
