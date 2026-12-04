import { createFileRoute } from "@tanstack/react-router";
import { PersonPage } from "@/ledger/features/people/person-page";
import {
  identitiesOptions,
  personEventsOptions,
  personOptions,
} from "@/ledger/queries/people-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/people/$personId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(personOptions(params.personId)),
      queryClient.ensureQueryData(identitiesOptions()),
      queryClient.ensureInfiniteQueryData(personEventsOptions(params.personId)),
    ]),
  component: PersonPage,
});
