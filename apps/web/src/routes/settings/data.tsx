import { createFileRoute } from "@tanstack/react-router";
import { DataPage } from "@/ledger/features/settings/data/data-page";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { usageOptions } from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/data")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(usageOptions()),
      queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: DataPage,
});
