import { createFileRoute } from "@tanstack/react-router";
import { LinearConnectionPage } from "@/ledger/features/sources/linear-connection-page";
import {
  linearStatusOptions,
  linearTeamsOptions,
} from "@/ledger/queries/linear-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute(
  "/_dashboard/sources/linear/$organizationId"
)({
  loader: ({ context, params }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(linearStatusOptions()),
      queryClient.ensureQueryData(linearTeamsOptions(params.organizationId)),
    ]),
  component: LinearConnectionPage,
});
