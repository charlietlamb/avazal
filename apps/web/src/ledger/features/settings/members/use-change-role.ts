import { useAccount } from "@/ledger/api/account-context";
import type { Role } from "@/ledger/api/contract/workspace";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  membersOptions,
  sessionOptions,
  updateMemberMutation,
} from "@/ledger/queries/settings-queries";

export function useChangeRole(
  personId: string,
  rollback: (role: Role) => void
) {
  const queryKey = membersOptions().queryKey;
  return useSettingsSave({
    mutation: updateMemberMutation(useAccount()),
    cache: {
      queryKey,
      apply: (members, change) => ({
        ...members,
        items: members.items.map((member) =>
          member.personId === change.personId
            ? { ...member, role: change.role }
            : member
        ),
      }),
      onRollback: (previous) => {
        const member = previous.items.find(
          (candidate) => candidate.personId === personId
        );
        if (member !== undefined) {
          rollback(member.role);
        }
      },
    },
    refresh: [queryKey, sessionOptions().queryKey],
    saved: "Role changed",
    failed: "Couldn’t change role",
  });
}
