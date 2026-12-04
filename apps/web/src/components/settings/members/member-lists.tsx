import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import type { OrganizationSettings } from "@avazal/schema/organization";
import { List } from "@avazal/ui/components/list/list";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { plural } from "@avazal/ui/lib/text/plural";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { InvitationRow } from "@/components/settings/members/invitation-row";
import { MemberRoleSelect } from "@/components/settings/members/member-role-select";
import { MemberRow } from "@/components/settings/members/member-row";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import type { FullOrganization } from "@/settings/api/settings-queries";
import { memberAccess } from "@/settings/members/member-access";
import {
  type MemberActions,
  useRevokingInvites,
} from "@/settings/members/use-members";

const INVITE_EXPIRY = "Expire after 48 hours";

function NoPendingInvites() {
  return (
    <li className="flex min-h-12 items-center px-4 py-2 text-ink-faint text-label leading-5">
      No pending invites.
    </li>
  );
}

export function MemberListsPlaceholder() {
  return (
    <>
      <SettingsFrame.Card title="People" trailing={plural(1, "member")}>
        <List.Row>
          <ContactAvatar
            className="size-7.5"
            email="you@example.com"
            name="Your name"
            size={28}
          />
          <List.Content>
            <List.Title>Your name</List.Title>
            <List.Description>you@example.com</List.Description>
          </List.Content>
          <SettingsLane kind="control">
            <MemberRoleSelect
              label="Role"
              onChange={() => undefined}
              options={[]}
              value="owner"
            />
          </SettingsLane>
        </List.Row>
      </SettingsFrame.Card>
      <SettingsFrame.Card title="Pending invites" trailing={INVITE_EXPIRY}>
        <NoPendingInvites />
      </SettingsFrame.Card>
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
  const revoking = useRevokingInvites();
  const pending = (workspace?.invitations ?? []).filter(
    (invitation) => invitation.status === "pending"
  );
  const members = workspace?.members ?? [];
  const removeLane = members.some(
    (member) =>
      memberAccess({
        me,
        myRole: settings.role,
        target: {
          role: parseOrganizationRole(member.role),
          userId: member.userId,
        },
      }).canRemove
  );
  return (
    <>
      <SettingsFrame.Card
        title="People"
        trailing={plural(members.length, "member")}
      >
        {members.map((member) => (
          <MemberRow
            actions={actions}
            key={member.id}
            me={me}
            member={member}
            myRole={settings.role}
            removeLane={removeLane}
          />
        ))}
      </SettingsFrame.Card>
      <SettingsFrame.Card title="Pending invites" trailing={INVITE_EXPIRY}>
        {pending.length === 0 ? <NoPendingInvites /> : null}
        {pending.map((invitation) => (
          <InvitationRow
            invitation={invitation}
            key={invitation.id}
            onRevoke={
              manager ? () => actions.cancelInvite(invitation.id) : null
            }
            revoking={revoking.has(invitation.id)}
          />
        ))}
      </SettingsFrame.Card>
    </>
  );
}
