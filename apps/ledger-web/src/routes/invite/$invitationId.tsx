import { createFileRoute } from "@tanstack/react-router";
import { AcceptInvitePage } from "@/features/auth/invite/accept-invite-page";
import { invitationOptions } from "@/queries/auth-queries";

export const Route = createFileRoute("/invite/$invitationId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(invitationOptions(params.invitationId)),
  component: AcceptInvitePage,
});
