import { createFileRoute } from "@tanstack/react-router";
import { InboxPage } from "@/ledger/features/inbox/inbox-page";
import { validateInboxSearch } from "@/ledger/features/inbox/inbox-search";
import {
  INBOX_GROUPS,
  inboxItemOptions,
  inboxListOptions,
} from "@/ledger/queries/inbox-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/inbox")({
  validateSearch: validateInboxSearch,
  loaderDeps: ({ search }) => ({ open: search.open }),
  loader: ({ context, deps }) =>
    context.session === "signedIn" &&
    Promise.all([
      ...INBOX_GROUPS.map((group) =>
        queryClient.prefetchQuery(inboxListOptions(group))
      ),
      deps.open === undefined
        ? undefined
        : queryClient.prefetchQuery(inboxItemOptions(deps.open)),
    ]),
  component: InboxPage,
});
