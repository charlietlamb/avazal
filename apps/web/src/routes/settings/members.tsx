import { createFileRoute } from "@tanstack/react-router";
import { showsSampleData } from "@/ledger/api/ledger";
import { MembersPage } from "@/ledger/features/settings/members/members-page";
import {
  invitesOptions,
  membersOptions,
} from "@/ledger/queries/settings-queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/members")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(membersOptions()),
      showsSampleData && queryClient.ensureQueryData(invitesOptions()),
    ]),
  component: MembersPage,
});
