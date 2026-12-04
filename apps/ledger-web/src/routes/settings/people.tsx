import { createFileRoute } from "@tanstack/react-router";
import { PeopleSettingsPage } from "@/features/settings/people/people-settings-page";
import { identitiesOptions, peopleOptions } from "@/queries/people-queries";

export const Route = createFileRoute("/settings/people")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(identitiesOptions()),
      context.queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: PeopleSettingsPage,
});
