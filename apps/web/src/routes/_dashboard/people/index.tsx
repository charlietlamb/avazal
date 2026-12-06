import { createFileRoute } from "@tanstack/react-router";
import { PeoplePage } from "@/ledger/features/people/people-page";
import { validatePeopleSearch } from "@/ledger/features/people/people-search";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/people/")({
  validateSearch: validatePeopleSearch,
  loader: ({ context }) =>
    context.session === "signedIn" &&
    queryClient.ensureQueryData(peopleOptions()),
  component: PeoplePage,
});
