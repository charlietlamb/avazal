import type { Member } from "@/ledger/api/contract/workspace";
import { showsSampleData } from "@/ledger/api/ledger";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { MemberRoleControls } from "@/ledger/features/settings/members/member-role-controls";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";

const roleLabel = (role: Member["role"]) =>
  ROLE_OPTIONS.find((option) => option.value === role)?.label;

export function MemberRow({ member }: { readonly member: Member }) {
  return (
    <Settings.Item>
      <PersonAvatar person={{ ...member, id: member.personId }} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {member.name}
      </span>
      {showsSampleData ? (
        <MemberRoleControls member={member} />
      ) : (
        <span className="text-ink-secondary text-label/4.5">
          {roleLabel(member.role)}
        </span>
      )}
    </Settings.Item>
  );
}
