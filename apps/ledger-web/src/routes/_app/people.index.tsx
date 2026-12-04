import { createFileRoute } from "@tanstack/react-router";
import { PeoplePage } from "@/features/people/people-page";
import { peopleSearchSchema } from "@/features/people/people-search";
import { peopleOptions } from "@/queries/people-queries";

export const Route = createFileRoute("/_app/people/")({
  validateSearch: peopleSearchSchema,
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(peopleOptions(deps.q)),
  component: PeoplePage,
});
