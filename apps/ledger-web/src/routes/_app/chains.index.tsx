import { createFileRoute } from "@tanstack/react-router";
import { ChainsPage } from "@/features/chains/chains-page";
import { chainsSearchSchema } from "@/features/chains/chains-search";
import { chainsOptions } from "@/queries/chain-queries";
import { peopleOptions } from "@/queries/people-queries";

export const Route = createFileRoute("/_app/chains/")({
  validateSearch: chainsSearchSchema,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(chainsOptions()),
      context.queryClient.ensureQueryData(peopleOptions()),
    ]),
  component: ChainsPage,
});
