import { createFileRoute } from "@tanstack/react-router";
import { DataPage } from "@/features/settings/data/data-page";
import { peopleOptions } from "@/queries/people-queries";
import { usageOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/settings/data")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(usageOptions()),
      context.queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: DataPage,
});
