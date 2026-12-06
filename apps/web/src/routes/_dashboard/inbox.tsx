import { createFileRoute } from "@tanstack/react-router";
import { InboxPage } from "@/ledger/features/inbox/inbox-page";
import { validateInboxSearch } from "@/ledger/features/inbox/inbox-search";
import {
  INBOX_GROUPS,
  inboxListOptions,
} from "@/ledger/queries/inbox-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/inbox")({
  validateSearch: validateInboxSearch,
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all(
      INBOX_GROUPS.map((group) =>
        queryClient.prefetchQuery(inboxListOptions(group))
      )
    ),
  component: InboxPage,
});
