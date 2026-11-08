import { createFileRoute } from "@tanstack/react-router";
import { MailPage } from "@/components/mail/shell/mail-page";
import { preloadMail } from "@/mail/data/mail-prefetch";
import { mailView, validateMailSearch } from "@/mail/data/mail-search";
import { queryClient } from "@/query-client";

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
