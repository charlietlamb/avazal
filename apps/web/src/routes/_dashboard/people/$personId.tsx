import { createFileRoute, notFound } from "@tanstack/react-router";
import { validateEventSearch } from "@/ledger/features/event/event-search";
import { PersonPage } from "@/ledger/features/people/person-page";
import {
  peopleOptions,
  personOf,
  suggestionsOptions,
} from "@/ledger/queries/people-queries";
import { personActivityOptions } from "@/ledger/queries/person-activity-queries";
import { queryClient } from "@/query-client";

const loadPerson = async (personId: string) => {
  const person = personOf(
    await queryClient.ensureQueryData(peopleOptions()),
    personId
  );
  if (person === undefined) {
    throw notFound();
  }
  await Promise.all([
    queryClient.ensureQueryData(suggestionsOptions()),
    queryClient.ensureInfiniteQueryData(personActivityOptions(person)),
  ]);
};

export const Route = createFileRoute("/_dashboard/people/$personId")({
  validateSearch: validateEventSearch,
  loader: ({ context, params }) =>
    context.session === "signedIn" && loadPerson(params.personId),
  component: PersonPage,
});
