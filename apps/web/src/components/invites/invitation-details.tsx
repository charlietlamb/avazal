import { Button } from "@avazal/ui/components/buttons/button";
import { InvitationHeading } from "@/components/invites/invitation-heading";
import type { InvitationProblem } from "@/settings/members/invitation-problem";
import { invitationRoleLabel } from "@/settings/members/member-access";

export interface InvitationSummary {
  readonly email: string;
  readonly inviterEmail: string;
  readonly organizationName: string;
  readonly role?: string | null;
}

export function InvitationDetails({
  accepting,
  declining,
  invitation,
  onAccept,
  onDecline,
  problem,
}: {
  readonly accepting: boolean;
  readonly declining: boolean;
  readonly invitation: InvitationSummary;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
  readonly problem: InvitationProblem | null;
}) {
  const pending = accepting || declining;
  const role = invitationRoleLabel(invitation.role);
  return (
    <>
      <InvitationHeading title={`Join ${invitation.organizationName}`}>
        {invitation.inviterEmail} invited {invitation.email} to join as{" "}
        {role.toLowerCase()}.
      </InvitationHeading>
      {problem ? (
        <p className="text-destructive text-xs leading-4" role="alert">
          {problem.title}. {problem.description}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          disabled={pending}
          onClick={onDecline}
          size="mail"
          variant="quiet"
        >
          {declining ? "Declining…" : "Decline"}
        </Button>
        <Button
          disabled={pending}
          onClick={onAccept}
          size="mail"
          variant="brand"
        >
          {accepting ? "Joining…" : "Accept and join"}
        </Button>
      </div>
    </>
  );
}
