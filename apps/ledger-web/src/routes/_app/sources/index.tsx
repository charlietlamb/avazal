import { createFileRoute } from "@tanstack/react-router";
import { SourcesPage } from "@/features/sources/sources-page";
import { sourcesSearchSchema } from "@/features/sources/sources-search";
import { sourceCatalogOptions, sourcesOptions } from "@/queries/source-queries";

export const Route = createFileRoute("/_app/sources/")({
  validateSearch: sourcesSearchSchema,
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(sourcesOptions()),
      context.queryClient.ensureQueryData(sourceCatalogOptions()),
    ]),
  component: SourcesPage,
});
