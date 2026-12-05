import { createFileRoute } from "@tanstack/react-router";
import { MembersPage } from "@/ledger/features/settings/members/members-page";
import {
  invitesOptions,
  membersOptions,
} from "@/ledger/queries/settings-queries";
import { account } from "@/lib/ledger-account/account";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/settings/members")({
  loader: ({ context }) =>
    context.session === "signedIn" &&
    Promise.all([
      queryClient.ensureQueryData(membersOptions()),
      queryClient.ensureQueryData(invitesOptions(account)),
    ]),
  component: MembersPage,
});
