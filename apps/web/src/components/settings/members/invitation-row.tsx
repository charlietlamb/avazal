import { parseOrganizationRole } from "@avazal/schema/organization";
import { Button } from "@avazal/ui/components/button";
import { SettingsRow } from "@/components/settings/settings-row";
import { inviteExpiry } from "@/settings/invite-expiry";
import { ROLE_LABELS } from "@/settings/member-access";
import type { OrganizationInvitation } from "@/settings/settings-queries";

export function InvitationRow({
  invitation,
  onRevoke,
}: {
  readonly invitation: OrganizationInvitation;
  readonly onRevoke: (() => Promise<unknown>) | null;
}) {
  const role = ROLE_LABELS[parseOrganizationRole(invitation.role ?? "member")];
  const expires = inviteExpiry(new Date(invitation.expiresAt), new Date());
  return (
    <SettingsRow
      action={
        onRevoke ? (
          <Button onClick={onRevoke} size="mail" variant="line">
            Revoke
          </Button>
        ) : undefined
      }
      description={`Invited as ${role} · ${expires}`}
      title={invitation.email}
    />
  );
}
