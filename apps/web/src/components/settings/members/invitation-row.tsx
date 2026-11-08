import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import type { OrganizationInvitation } from "@/settings/api/settings-queries";
import { inviteExpiry } from "@/settings/members/invite-expiry";
import { invitationRoleLabel } from "@/settings/members/member-access";

export function InvitationRow({
  invitation,
  onRevoke,
  revoking,
}: {
  readonly invitation: OrganizationInvitation;
  readonly onRevoke: (() => void) | null;
  readonly revoking: boolean;
}) {
  const role = invitationRoleLabel(invitation.role);
  const expires = inviteExpiry(new Date(invitation.expiresAt), new Date());
  return (
    <List.Row>
      <List.Content>
        <List.Title>
          <span className="block truncate">{invitation.email}</span>
        </List.Title>
        <List.Description>{`Invited as ${role} · ${expires}`}</List.Description>
      </List.Content>
      {onRevoke ? (
        <SettingsLane kind="action">
          <Button
            aria-label={`Revoke the invite for ${invitation.email}`}
            disabled={revoking}
            onClick={onRevoke}
            size="mail"
            variant="line"
          >
            {revoking ? "Revoking…" : "Revoke"}
          </Button>
        </SettingsLane>
      ) : null}
    </List.Row>
  );
}
