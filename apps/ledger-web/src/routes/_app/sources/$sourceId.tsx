import { createFileRoute } from "@tanstack/react-router";
import { SourceDetailPage } from "@/features/sources/source-detail-page";
import { deliveriesOptions, sourceOptions } from "@/queries/source-queries";

export const Route = createFileRoute("/_app/sources/$sourceId")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(sourceOptions(params.sourceId)),
      context.queryClient.ensureQueryData(deliveriesOptions(params.sourceId)),
    ]),
  component: SourceDetailPage,
});
