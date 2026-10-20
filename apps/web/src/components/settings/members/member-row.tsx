import {
  type OrganizationRole,
  parseOrganizationRole,
} from "@avazal/schema/organization";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MemberRoleSelect } from "@/components/settings/members/member-role-select";
import { RemoveMemberButton } from "@/components/settings/members/remove-member-button";
import { SettingsRow } from "@/components/settings/settings-row";
import { memberAccess } from "@/settings/member-access";
import type { OrganizationMember } from "@/settings/settings-queries";
import type { MemberActions } from "@/settings/use-members";

export function MemberRow({
  actions,
  me,
  member,
  myRole,
}: {
  readonly actions: MemberActions;
  readonly me: string;
  readonly member: OrganizationMember;
  readonly myRole: OrganizationRole;
}) {
  const role = parseOrganizationRole(member.role);
  const access = memberAccess({
    me,
    myRole,
    target: { role, userId: member.userId },
  });
  const name = member.user.name || member.user.email;
  return (
    <SettingsRow
      control={
        <div className="flex items-center gap-1">
          <MemberRoleSelect
            label={`Role for ${name}`}
            onChange={(next) =>
              actions.changeRole(member.id, next).catch(() => undefined)
            }
            options={access.roleOptions}
            role={role}
          />
          {access.canRemove ? (
            <RemoveMemberButton
              name={name}
              onRemove={() => actions.remove(member.id)}
            />
          ) : (
            <span aria-hidden="true" className="size-7" />
          )}
        </div>
      }
      description={<span className="block truncate">{member.user.email}</span>}
      leading={
        <ContactAvatar
          email={member.user.email}
          image={member.user.image}
          name={name}
          size="md"
        />
      }
      title={
        <>
          {name}
          {member.userId === me ? (
            <span className="pl-1.5 font-normal text-ink-faint">You</span>
          ) : null}
        </>
      }
    />
  );
}
