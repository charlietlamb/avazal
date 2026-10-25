import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import { Button } from "@avazal/ui/components/button";
import type { InvitationProblem } from "@/settings/invitation-problem";
import { ROLE_LABELS } from "@/settings/member-access";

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
  const role = ROLE_LABELS[parseOrganizationRole(invitation.role ?? "member")];
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-medium text-ink-faint text-xs leading-4">
          Invitation
        </span>
        <h1 className="font-semibold text-heading text-ink leading-7 tracking-heading">
          Join {invitation.organizationName}
        </h1>
        <p className="text-ink-muted text-label leading-5">
          {invitation.inviterEmail} invited {invitation.email} to join as{" "}
          {role.toLowerCase()}.
        </p>
      </div>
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
