import { createFileRoute } from "@tanstack/react-router";
import { MembersPage } from "@/features/settings/members/members-page";
import { invitesOptions, membersOptions } from "@/queries/settings-queries";

export const Route = createFileRoute("/settings/members")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(membersOptions()),
      context.queryClient.ensureQueryData(invitesOptions()),
    ]),
  component: MembersPage,
});
