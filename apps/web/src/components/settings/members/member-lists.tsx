import type { OrganizationSettings } from "@avazal/schema/organization";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { InvitationRow } from "@/components/settings/members/invitation-row";
import { MemberRow } from "@/components/settings/members/member-row";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import { useSessionUser } from "@/lib/auth-client";
import type { FullOrganization } from "@/settings/settings-queries";
import type { MemberActions } from "@/settings/use-members";

const peopleCount = (count: number) =>
  count === 1
    ? "1 person in this workspace."
    : `${count} people in this workspace.`;

export function MemberListsPlaceholder() {
  return (
    <>
      <SettingsGroup description={peopleCount(2)} title="People">
        <SettingsList>
          <SettingsRow description="you@example.com" title="Your name" />
          <SettingsRow description="teammate@example.com" title="Teammate" />
        </SettingsList>
      </SettingsGroup>
      <SettingsGroup
        description="Invites expire after 48 hours."
        title="Pending invites"
      >
        <EmptyState title="No pending invites" />
      </SettingsGroup>
    </>
  );
}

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
  const members = workspace?.members ?? [];
  return (
    <>
      <SettingsGroup description={peopleCount(members.length)} title="People">
        <SettingsList>
          {members.map((member) => (
            <MemberRow
              actions={actions}
              key={member.id}
              me={me}
              member={member}
              myRole={settings.role}
            />
          ))}
        </SettingsList>
      </SettingsGroup>
      <SettingsGroup
        description="Invites expire after 48 hours."
        title="Pending invites"
      >
        {pending.length === 0 ? (
          <EmptyState title="No pending invites" />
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
