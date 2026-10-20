import { parseOrganizationRole } from "@avazal/schema/organization";
import { Button } from "@avazal/ui/components/button";
import { ROLE_LABELS } from "@/settings/member-access";

export interface InvitationSummary {
  readonly email: string;
  readonly inviterEmail: string;
  readonly organizationName: string;
  readonly role?: string | null;
}

export function InvitationDetails({
  invitation,
  onAccept,
  onDecline,
  pending,
  problem,
}: {
  readonly invitation: InvitationSummary;
  readonly onAccept: () => void;
  readonly onDecline: () => void;
  readonly pending: boolean;
  readonly problem: string | null;
}) {
  const role = ROLE_LABELS[parseOrganizationRole(invitation.role ?? "member")];
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-medium text-ink-faint text-xs leading-4">
          Invitation
        </span>
        <h1 className="font-semibold text-[23px] text-ink leading-7 tracking-[-0.02em]">
          Join {invitation.organizationName}
        </h1>
        <p className="text-[13px] text-ink-muted leading-5">
          {invitation.inviterEmail} invited {invitation.email} to join as{" "}
          {role.toLowerCase()}.
        </p>
      </div>
      {problem ? (
        <p className="text-destructive text-xs leading-4" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          disabled={pending}
          onClick={onDecline}
          size="mail"
          variant="quiet"
        >
          Decline
        </Button>
        <Button
          disabled={pending}
          onClick={onAccept}
          size="mail"
          variant="brand"
        >
          {pending ? "Joining…" : "Accept and join"}
        </Button>
      </div>
    </>
  );
}
