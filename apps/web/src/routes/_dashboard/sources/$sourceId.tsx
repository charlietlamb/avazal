import { createFileRoute } from "@tanstack/react-router";
import { SourceDetailPage } from "@/ledger/features/sources/source-detail-page";
import {
  deliveriesOptions,
  sourceOptions,
} from "@/ledger/queries/source-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_dashboard/sources/$sourceId")({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(sourceOptions(params.sourceId)),
      queryClient.ensureQueryData(deliveriesOptions(params.sourceId)),
    ]),
  component: SourceDetailPage,
});
