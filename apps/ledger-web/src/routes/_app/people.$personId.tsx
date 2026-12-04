import { createFileRoute } from "@tanstack/react-router";
import { PersonPage } from "@/features/people/person-page";
import {
  identitiesOptions,
  personEventsOptions,
  personOptions,
} from "@/queries/people-queries";

export const Route = createFileRoute("/_app/people/$personId")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(personOptions(params.personId)),
      context.queryClient.ensureQueryData(identitiesOptions()),
      context.queryClient.ensureInfiniteQueryData(
        personEventsOptions(params.personId)
      ),
    ]),
  component: PersonPage,
});
