import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import { Button } from "@avazal/ui/components/button";
import { useState } from "react";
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
  const [revoking, setRevoking] = useState(false);
  const revoke = (run: () => Promise<unknown>) => {
    setRevoking(true);
    run()
      .catch(() => undefined)
      .finally(() => setRevoking(false));
  };
  return (
    <SettingsRow
      action={
        onRevoke ? (
          <Button
            aria-label={`Revoke the invite for ${invitation.email}`}
            disabled={revoking}
            onClick={() => revoke(onRevoke)}
            size="mail"
            variant="line"
          >
            {revoking ? "Revoking…" : "Revoke"}
          </Button>
        ) : undefined
      }
      description={`Invited as ${role} · ${expires}`}
      title={<span className="block truncate">{invitation.email}</span>}
    />
  );
}
