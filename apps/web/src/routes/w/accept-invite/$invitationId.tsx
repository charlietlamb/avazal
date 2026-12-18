import { createFileRoute } from "@tanstack/react-router";
import { AcceptInvite } from "@/components/invites/accept-invite";

export const Route = createFileRoute("/w/accept-invite/$invitationId")({
  component: AcceptInviteRoute,
});

function AcceptInviteRoute() {
  const { invitationId } = Route.useParams();
  return <AcceptInvite invitationId={invitationId} key={invitationId} />;
}
