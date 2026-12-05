import { createFileRoute } from "@tanstack/react-router";
import { PeopleSettingsPage } from "@/ledger/features/settings/people/people-settings-page";
import {
  identitiesOptions,
  peopleOptions,
} from "@/ledger/queries/people-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/people")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(identitiesOptions()),
      queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: PeopleSettingsPage,
});
