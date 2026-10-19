import type { OrganizationSettings } from "@avazal/schema/organization";
import { InvitationRow } from "@/components/settings/members/invitation-row";
import { MemberRow } from "@/components/settings/members/member-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { useSessionUser } from "@/lib/auth-client";
import type { FullOrganization } from "@/settings/settings-queries";
import type { MemberActions } from "@/settings/use-members";

export function MemberLists({
  actions,
  manager,
  settings,
  workspace,
}: {
  readonly actions: MemberActions;
  readonly manager: boolean;
  readonly settings: OrganizationSettings;
  readonly workspace: FullOrganization | null;
}) {
  const me = useSessionUser()?.id ?? "";
  const pending = (workspace?.invitations ?? []).filter(
    (invitation) => invitation.status === "pending"
  );
  return (
    <>
      <SettingsList>
        {(workspace?.members ?? []).map((member) => (
          <MemberRow
            actions={actions}
            key={member.id}
            me={me}
            member={member}
            myRole={settings.role}
          />
        ))}
      </SettingsList>
      <SettingsGroup
        description="Invites expire after 48 hours."
        title="Pending invites"
      >
        {pending.length === 0 ? (
          <p className="rounded-[10px] border border-border border-dashed px-4 py-5 text-center text-ink-faint text-xs leading-4">
            No pending invites.
          </p>
        ) : (
          <SettingsList>
            {pending.map((invitation) => (
              <InvitationRow
                invitation={invitation}
                key={invitation.id}
                onRevoke={
                  manager ? () => actions.cancelInvite(invitation.id) : null
                }
              />
            ))}
          </SettingsList>
        )}
      </SettingsGroup>
    </>
  );
}
