import { createFileRoute } from "@tanstack/react-router";
import { MailPage } from "@/components/mail/mail-page";
import { queryClient } from "@/lib/query-client";
import { preloadMail } from "@/mail/mail-prefetch";
import { mailView, validateMailSearch } from "@/mail/mail-search";

export const Route = createFileRoute("/_authed/")({
  validateSearch: validateMailSearch,
  ssr: false,
  loaderDeps: ({ search }) => search,
  loader: ({ cause, context, deps }) => {
    if (context.session === "signedIn") {
      preloadMail(queryClient, deps, { warm: cause === "enter" });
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
